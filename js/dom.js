export const principalAmountInput = document.getElementById('principalAmount');
export const timeValueInput = document.getElementById('timeValue');
export const timeUnitInputs = document.querySelectorAll('input[name="timeUnit"]');
export const futureValueInput = document.getElementById('futureValue');
export const interestEarnedInput = document.getElementById('interestEarned');
export const impliedEarSpan = document.getElementById('impliedEar');

export const calculationOptions = document.getElementById('calculationOptions');
export const interestCalculationHint = document.getElementById('interestCalculationHint');

export const MATRIX_INPUTS = Object.create(null);

const amountFormatter = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
});

export function formatAmount(value) {
    return amountFormatter.format(value);
}

export function readNumber(input) {
    const value = input.value.trim().replace(/,/g, '');
    if (value === '') return null;

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

export function setImpliedEar(ear) {
    impliedEarSpan.textContent =
        ear === null || !Number.isFinite(ear)
            ? 'N/A'
            : `${(ear * 100).toFixed(4)}%`;
}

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