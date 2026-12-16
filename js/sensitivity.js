
// SHOII STORE — Free Fire 0–200 Sensitivity Engine

const PERF_BASE = {
  low: {
    general: 174,
    redDot: 164,
    scope2x: 150,
    scope4x: 132,
    sniper: 92,
    freeLook: 144
  },
  medium: {
    general: 182,
    redDot: 172,
    scope2x: 158,
    scope4x: 140,
    sniper: 100,
    freeLook: 154
  },
  high: {
    general: 188,
    redDot: 180,
    scope2x: 166,
    scope4x: 148,
    sniper: 108,
    freeLook: 164
  },
  flagship: {
    general: 193,
    redDot: 186,
    scope2x: 174,
    scope4x: 156,
    sniper: 116,
    freeLook: 172
  }
};

const STYLE_DELTA = {
  drag_headshot: {
    general: 6, redDot: 8, scope2x: 5,
    scope4x: 2, sniper: -4, freeLook: 4
  },
  one_tap: {
    general: 4, redDot: 10, scope2x: 3,
    scope4x: -2, sniper: -6, freeLook: 0
  },
  rush: {
    general: 7, redDot: 6, scope2x: 7,
    scope4x: 4, sniper: 2, freeLook: 8
  },
  balanced: {
    general: 0, redDot: 0, scope2x: 0,
    scope4x: 0, sniper: 0, freeLook: 0
  },
  precision: {
    general: -6, redDot: -4, scope2x: -5,
    scope4x: -6, sniper: 8, freeLook: -4
  }
};

function clamp(value, min = 40, max = 200) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Finds the best matching admin preset.
 * Device, brand and model must match exactly.
 */
export function findAdminPreset(
  presets,
  {
    osType,
    brand,
    model,
    ramGb,
    performance,
    playStyle
  }
) {
  if (!Array.isArray(presets) || presets.length === 0) {
    return null;
  }

  const exactDevice = presets.filter((preset) => {
    if (preset.is_active === false) return false;

    return (
      normalize(preset.os_type) === normalize(osType) &&
      normalize(preset.brand_name) === normalize(brand) &&
      normalize(preset.model_name) === normalize(model)
    );
  });

  if (!exactDevice.length) return null;

  let bestPreset = null;
  let bestScore = -1;

  for (const preset of exactDevice) {
    let score = 0;

    if (
      preset.ram_gb != null &&
      preset.ram_gb !== "" &&
      Number(preset.ram_gb) !== Number(ramGb)
    ) {
      continue;
    }

    if (
      preset.performance_tier &&
      normalize(preset.performance_tier) !== normalize(performance)
    ) {
      continue;
    }

    if (
      preset.play_style &&
      normalize(preset.play_style) !== normalize(playStyle)
    ) {
      continue;
    }

    if (preset.ram_gb != null && preset.ram_gb !== "") {
      score += 1;
    }

    if (preset.performance_tier) score += 1;
    if (preset.play_style) score += 1;

    if (score > bestScore) {
      bestScore = score;
      bestPreset = preset;
    }
  }

  return bestPreset;
}

/**
 * Generates Free Fire sensitivity values.
 */
export function generateSensitivityPreset({
  osType = "android",
  brand = "Samsung",
  model = "Samsung Galaxy A15",
  customModel = "",
  ramGb = 6,
  performance = "medium",
  playStyle = "balanced",
  adminPresets = [],
  variationIndex = 0
}) {
  const effectiveModel =
    model === "Other Model" && customModel.trim()
      ? customModel.trim()
      : model;

  const matchedAdmin = findAdminPreset(adminPresets, {
    osType,
    brand,
    model: effectiveModel,
    ramGb,
    performance,
    playStyle
  });

  if (matchedAdmin) {
    const values = {
      general: Number(matchedAdmin.general),
      redDot: Number(matchedAdmin.red_dot),
      scope2x: Number(matchedAdmin.scope_2x),
      scope4x: Number(matchedAdmin.scope_4x),
      sniper: Number(matchedAdmin.sniper_scope),
      freeLook: Number(matchedAdmin.free_look)
    };

    for (const key of Object.keys(values)) {
      values[key] = clamp(values[key]);
    }

    return {
      source: "admin",
      sourceLabel: "Admin Custom Preset (200 Scale)",
      notes:
        matchedAdmin.notes ||
        "Custom preset configured by SHOII STORE admin.",
      profile: {
        osType,
        brand,
        model: effectiveModel,
        ramGb,
        performance,
        playStyle
      },
      values
    };
  }

  const base = PERF_BASE[performance] || PERF_BASE.medium;
  const styleAdj = STYLE_DELTA[playStyle] || STYLE_DELTA.balanced;

  const ramNum = Number(ramGb) || 6;

  const ramAdj =
    ramNum <= 3
      ? -4
      : ramNum === 4
        ? -2
        : ramNum >= 12
          ? 4
          : ramNum >= 8
            ? 2
            : 0;

  const osAdj = normalize(osType) === "ios" ? -3 : 0;

  const offsets = [0, 2, -2, 4, -3];
  const index = Math.abs(Number(variationIndex) || 0);
  const fineTune = offsets[index % offsets.length];

  const values = {
    general: clamp(
      base.general + styleAdj.general + ramAdj + osAdj + fineTune
    ),
    redDot: clamp(
      base.redDot + styleAdj.redDot + ramAdj + osAdj + fineTune
    ),
    scope2x: clamp(
      base.scope2x + styleAdj.scope2x + ramAdj + osAdj + fineTune
    ),
    scope4x: clamp(
      base.scope4x +
      styleAdj.scope4x +
      Math.round(ramAdj / 2) +
      fineTune
    ),
    sniper: clamp(
      base.sniper + styleAdj.sniper + fineTune
    ),
    freeLook: clamp(
      base.freeLook + styleAdj.freeLook + ramAdj + fineTune
    )
  };

  return {
    source: "rule",
    sourceLabel: "Starting Preset (0–200 Scale)",
    notes:
      "Starting sensitivity calculated from device tier, RAM and play style. Test in Training Mode and fine-tune by +/- 5.",
    profile: {
      osType,
      brand,
      model: effectiveModel,
      ramGb: ramNum,
      performance,
      playStyle
    },
    values
  };
}

/**
 * Formats generated sensitivity for copying.
 */
export function formatSensitivityForClipboard(result) {
  const { profile, values, sourceLabel } = result;

  return [
    "SHOII STORE — Free Fire Sensitivity Preset (0–200 Scale)",
    `Preset Type: ${sourceLabel}`,
    `Device: ${profile.osType === "ios" ? "iPhone / iOS" : "Android"} | ${profile.brand} | ${profile.model}`,
    `Specs: ${profile.ramGb}GB RAM | ${profile.performance} | ${profile.playStyle}`,
    "",
    `General: ${values.general} / 200`,
    `Red Dot: ${values.redDot} / 200`,
    `2X Scope: ${values.scope2x} / 200`,
    `4X Scope: ${values.scope4x} / 200`,
    `Sniper Scope: ${values.sniper} / 200`,
    `Free Look: ${values.freeLook} / 200`
  ].join("\n");
  }
    
