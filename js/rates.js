const MAPPING = {
    Daily: 365,
    Monthly: 12,
    Quarterly: 4,
    Annual: 1,
};

export const PERIOD_NAMES = Object.keys(MAPPING);
export const RATE_TYPES = ['nominal', 'effective_period'];

/**
 * Converts a rate-matrix input into an Effective Annual Rate.
 *
 * @param {HTMLInputElement} input
 * @param {string} type
 * @param {string} period
 * @returns {number | null}
 */
export function calculateEffectiveAnnualRate(input, type, period) {
    const value = Number(input.value);
    if (!Number.isFinite(value) || input.value.trim() === '') return null;

    const periods = MAPPING[period];
    if (!periods || !['nominal', 'effective_period'].includes(type)) {
        return null;
    }

    const rate = value / 100;
    const periodicRate = type === 'effective_period' ? rate : rate / periods;

    if (periodicRate <= -1) return null;

    const ear = Math.pow(1 + periodicRate, periods) - 1;
    return Number.isFinite(ear) && ear > -1 ? ear : null;
}

/**
 * Updates every rate-matrix field from an Effective Annual Rate.
 *
 * @param {Record<string, HTMLInputElement>} inputs
 * @param {number} ear
 * @param {string | null} excludeId
 */
export function updateMatrix(inputs, ear, excludeId = null) {
    for (const [id, input] of Object.entries(inputs)) {
        if (id === excludeId) continue;

        const [, type, period] =
            id.match(/^(nominal|effective_period)_(Daily|Monthly|Quarterly|Annual)$/);

        const periods = MAPPING[period];
        const effectivePeriodRate = Math.pow(1 + ear, 1 / periods) - 1;

        const result = type === 'effective_period'
            ? effectivePeriodRate * 100
            : effectivePeriodRate * periods * 100;

        input.value = result.toFixed(6);
    }
}

/**
 * Calculates the growth factor for an EAR and time horizon.
 *
 * @param {number | null} ear
 * @param {number | null} timeInYears
 * @returns {number | null}
 */
export function getGrowthFactor(ear, timeInYears) {
    if (ear === null || ear <= -1 || timeInYears === null || timeInYears <= 0) {
        return null;
    }

    const factor = Math.pow(1 + ear, timeInYears);
    return Number.isFinite(factor) && factor > 0 ? factor : null;
}

/**
 * Solves the Effective Annual Rate from PV, FV, and time.
 *
 * @param {number} principal
 * @param {number} futureValue
 * @param {number} timeInYears
 * @returns {number | null}
 */
export function solveForEar(principal, futureValue, timeInYears) {
    if (principal <= 0 || futureValue <= 0 || timeInYears <= 0) {
        return null;
    }

    const ear = Math.pow(futureValue / principal, 1 / timeInYears) - 1;
    return Number.isFinite(ear) ? ear : null;
}
