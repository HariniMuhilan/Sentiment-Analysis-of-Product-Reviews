const Z_95 = 1.959963984540054;

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function erf(value) {
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
}

export function normalCdf(value) {
  return 0.5 * (1 + erf(value / Math.SQRT2));
}

export function wilsonInterval(proportion, sampleSize, z = Z_95) {
  if (!Number.isFinite(sampleSize) || sampleSize <= 0 || !Number.isFinite(proportion)) {
    return null;
  }
  const p = clamp(proportion);
  const denominator = 1 + (z * z) / sampleSize;
  const center = (p + (z * z) / (2 * sampleSize)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p)) / sampleSize + (z * z) / (4 * sampleSize * sampleSize))) / denominator;
  return [clamp(center - margin), clamp(center + margin)];
}

export function cohensH(proportionA, proportionB) {
  return 2 * Math.asin(Math.sqrt(clamp(proportionA))) - 2 * Math.asin(Math.sqrt(clamp(proportionB)));
}

export function effectMagnitude(effectSize) {
  const absolute = Math.abs(effectSize);
  if (absolute < 0.2) return 'negligible';
  if (absolute < 0.5) return 'small';
  if (absolute < 0.8) return 'medium';
  return 'large';
}

export function twoProportionTest(successA, sampleA, successB, sampleB, alpha = 0.05) {
  if (sampleA <= 0 || sampleB <= 0) {
    return { pValue: null, ciLow: null, ciHigh: null, effectSize: null, significant: null };
  }
  const pA = successA / sampleA;
  const pB = successB / sampleB;
  const pooled = (successA + successB) / (sampleA + sampleB);
  const standardError = Math.sqrt(pooled * (1 - pooled) * (1 / sampleA + 1 / sampleB));
  const difference = pA - pB;
  const effectSize = cohensH(pA, pB);

  if (!Number.isFinite(standardError) || standardError === 0) {
    return {
      pValue: null,
      ciLow: null,
      ciHigh: null,
      effectSize,
      effectMagnitude: effectMagnitude(effectSize),
      significant: null,
    };
  }

  const z = difference / standardError;
  const rawP = 2 * (1 - normalCdf(Math.abs(z)));
  const pValue = rawP <= 0 ? 0 : Math.min(1, rawP);
  const intervalA = wilsonInterval(pA, sampleA);
  const intervalB = wilsonInterval(pB, sampleB);
  let ciLow = null;
  let ciHigh = null;
  if (intervalA && intervalB) {
    ciLow = difference - Math.sqrt((pA - intervalA[0]) ** 2 + (intervalB[1] - pB) ** 2);
    ciHigh = difference + Math.sqrt((intervalA[1] - pA) ** 2 + (pB - intervalB[0]) ** 2);
  }
  return {
    pValue,
    ciLow,
    ciHigh,
    effectSize,
    effectMagnitude: effectMagnitude(effectSize),
    significant: pValue < alpha,
  };
}

export function compareMarketplaces(rows, options = {}) {
  const threshold = options.threshold ?? 30;
  const alpha = options.alpha ?? 0.05;
  const marketplaces = rows.map((row) => {
    const reviewCount = Number(row.reviewCount || 0);
    const positiveCount = Number(row.positiveCount || 0);
    return {
      key: row.key,
      label: row.label,
      reviewCount,
      positiveCount,
      positiveRate: reviewCount > 0 ? positiveCount / reviewCount : null,
      avgRating: row.avgRating ?? null,
      qualifies: reviewCount >= threshold,
    };
  }).sort((a, b) => b.reviewCount - a.reviewCount || a.label.localeCompare(b.label));

  const qualifying = marketplaces.filter((marketplace) => marketplace.qualifies);
  const pairwise = [];
  for (let i = 0; i < qualifying.length; i += 1) {
    for (let j = i + 1; j < qualifying.length; j += 1) {
      const a = qualifying[i];
      const b = qualifying[j];
      const test = twoProportionTest(
        a.positiveCount,
        a.reviewCount,
        b.positiveCount,
        b.reviewCount,
        alpha,
      );
      const difference = a.positiveRate - b.positiveRate;
      pairwise.push({
        marketplaceA: { key: a.key, label: a.label, sampleSize: a.reviewCount, positiveRate: a.positiveRate },
        marketplaceB: { key: b.key, label: b.label, sampleSize: b.reviewCount, positiveRate: b.positiveRate },
        differencePp: difference * 100,
        ciLowPp: test.ciLow === null ? null : test.ciLow * 100,
        ciHighPp: test.ciHigh === null ? null : test.ciHigh * 100,
        pValue: test.pValue,
        effectSize: test.effectSize,
        effectMagnitude: test.effectMagnitude ?? null,
        significant: test.significant,
        higher: difference > 0 ? a.key : difference < 0 ? b.key : null,
      });
    }
  }

  let reason = null;
  if (marketplaces.length < 2) {
    reason = 'Only one marketplace has reviews for this product, so a cross-marketplace comparison is not available.';
  } else if (qualifying.length < 2) {
    reason = `At least ${threshold} reviews per marketplace are required for inferential comparison. ${qualifying.length} of ${marketplaces.length} marketplaces meet that threshold.`;
  } else if (pairwise.length > 0 && pairwise.every((pair) => pair.pValue === null)) {
    reason = 'The qualifying marketplaces have no variation in positive sentiment share, so a significance test is not defined.';
  }

  const available = marketplaces.length >= 2 && qualifying.length >= 2 && reason === null;
  const significantPairs = pairwise.filter((pair) => pair.significant === true);
  let summary;
  if (!available) {
    summary = reason;
  } else if (significantPairs.length > 0) {
    summary = `${significantPairs.length} of ${pairwise.length} pairwise comparisons show a statistically significant difference in positive sentiment share at the 5% level. These are associations in this sample, not proof that one marketplace is best.`;
  } else {
    summary = 'No statistically significant difference in positive sentiment share was detected at the 5% level. This does not prove the marketplaces are equivalent.';
  }

  return {
    available,
    threshold,
    alpha,
    method: 'Two-sided two-proportion z-test; 95% Newcombe confidence interval for the difference; Cohen’s h effect size.',
    marketplaces,
    qualifyingMarketplaceCount: qualifying.length,
    pairwise,
    significantPairCount: significantPairs.length,
    summary,
    reason,
  };
}
