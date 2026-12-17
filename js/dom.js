// @ts-check

export const principalAmountInput =
    /** @type {HTMLInputElement} */ (
        document.getElementById('principalAmount')
    );

/** @type {HTMLInputElement} */
export const timeValueInput = /** @type {HTMLInputElement} */ (
    document.getElementById('timeValue')
);

/** @type {NodeListOf<HTMLInputElement>} */
export const timeUnitInputs = /** @type {NodeListOf<HTMLInputElement>} */ (
    document.querySelectorAll('input[name="timeUnit"]')
);

/** @type {HTMLInputElement} */
export const futureValueInput = /** @type {HTMLInputElement} */ (
    document.getElementById('futureValue')
);

/** @type {HTMLInputElement} */
export const interestEarnedInput = /** @type {HTMLInputElement} */ (
    document.getElementById('interestEarned')
);

/** @type {HTMLSpanElement} */
export const impliedEarSpan = /** @type {HTMLSpanElement} */ (
    document.getElementById('impliedEar')
);

/** @type {HTMLElement} */
export const calculationOptions = /** @type {HTMLElement} */ (
    document.getElementById('calculationOptions')
);

/** @type {HTMLElement} */
export const interestCalculationHint = /** @type {HTMLElement} */ (
    document.getElementById('interestCalculationHint')
);

/** @type {Record<string, HTMLInputElement>} */
export const MATRIX_INPUTS = Object.create(null);

const amountFormatter = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
});

/**
 * @param {number} value
 * @returns {string}
 */
export function formatAmount(value) {
    return amountFormatter.format(value);
}

/**
 * @param {HTMLInputElement | null} input
 * @returns {number | null}
 */
export function readNumber(input) {
    if (!input) return null;

    const value = input.value.trim().replace(/,/g, '');
    if (value === '') return null;

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

/**
 * @param {number | null} ear
 */
export function setImpliedEar(ear) {
    impliedEarSpan.textContent =
        ear === null || !Number.isFinite(ear)
            ? 'N/A'
            : `${(ear * 100).toFixed(4)}%`;
}

/**
 * @param {number | null} principal
 * @param {number | null} futureValue
 */
export function setInterest(principal, futureValue) {
    if (
        principal === null || principal <= 0 ||
        futureValue === null || futureValue <= 0
    ) {
        interestEarnedInput.value = '';
        return;
    }

    interestEarnedInput.value = formatAmount(futureValue - principal);
}