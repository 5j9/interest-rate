const MAPPING = {
    Daily: 365,
    Monthly: 12,
    Quarterly: 4,
    Annual: 1,
};

const PERIOD_NAMES = Object.keys(MAPPING);
const RATE_TYPES = ['nominal', 'effective_period'];
const MATRIX_INPUTS = Object.create(null);

const principalAmountInput = document.getElementById('principalAmount');
const timeValueInput = document.getElementById('timeValue');
const timeUnitInputs = document.querySelectorAll('input[name="timeUnit"]');
const futureValueInput = document.getElementById('futureValue');
const interestEarnedInput = document.getElementById('interestEarned');
const impliedEarSpan = document.getElementById('impliedEar');
const rateEditModeInput = document.getElementById('rateEditMode');
const interestEditModeInput = document.getElementById('interestEditMode');

// The currently selected effective annual rate, as a decimal.
let currentEar = 0.05;

// --- Rate matrix setup ---

for (const period of PERIOD_NAMES) {
    for (const type of RATE_TYPES) {
        const id = `${type}_${period}`;
        const input = document.getElementById(id);

        if (!input) continue;

        MATRIX_INPUTS[id] = input;
        input.addEventListener('input', () => handleRateInput(id));
    }
}

// --- General input setup ---

principalAmountInput.addEventListener('input', () => {
    // Editing principal keeps the selected rate fixed.
    calculateFromRate('principal');
});

futureValueInput.addEventListener('input', handleFutureValueInput);

interestEarnedInput.addEventListener('input', handleInterestInput);

timeValueInput.addEventListener('input', handleTimeChange);
timeUnitInputs.forEach(input => {
    input.addEventListener('change', handleTimeChange);
});

[principalAmountInput, futureValueInput, interestEarnedInput]
    .forEach(input => {
        input.addEventListener('blur', () => {
            const value = readNumber(input);
            if (value !== null) input.value = formatAmount(value);
        });
    });

// --- Parsing and validation ---

const amountFormatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

function formatAmount(value) {
    return amountFormatter.format(value);
}

function readNumber(input) {
    const value = input.value.trim().replace(/,/g, '');
    if (value === '') return null;

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function getTimeInYears() {
    const value = readNumber(timeValueInput);
    if (value === null || value <= 0) return null;

    const selectedUnit = document.querySelector('input[name="timeUnit"]:checked')?.value;

    switch (selectedUnit) {
        case 'days':
            return value / 365;
        case 'months':
            return value / 12;
        case 'years':
        default:
            return value;
    }
}

function getGrowthFactor(ear, timeInYears) {
    if (ear === null || ear <= -1 || timeInYears === null || timeInYears <= 0) {
        return null;
    }

    const factor = Math.pow(1 + ear, timeInYears);
    return Number.isFinite(factor) && factor > 0 ? factor : null;
}

function setImpliedEar(ear) {
    impliedEarSpan.textContent =
        ear === null || !Number.isFinite(ear)
            ? 'N/A'
            : `${(ear * 100).toFixed(4)}%`;
}

function setInterest(principal, futureValue) {
    interestEarnedInput.value = formatAmount(futureValue - principal);
}

function clearRateMatrix(excludeId = null) {
    for (const [id, input] of Object.entries(MATRIX_INPUTS)) {
        if (id !== excludeId) input.value = '';
    }
}

// --- Rate conversion ---

/**
 * Converts a rate-matrix input into an Effective Annual Rate.
 *
 * @param {string} inputId
 * @returns {number | null}
 */
function calculateEffectiveAnnualRate(inputId) {
    const input = MATRIX_INPUTS[inputId];
    if (!input) return null;

    const value = readNumber(input);
    if (value === null) return null;

    const [, type, period] = inputId.match(/^(nominal|effective_period)_(Daily|Monthly|Quarterly|Annual)$/) ?? [];
    if (!type || !period) return null;

    const periods = MAPPING[period];
    const rate = value / 100;
    const periodicRate = type === 'effective_period' ? rate : rate / periods;

    // A compounding period cannot reduce the balance to zero or below.
    if (periodicRate <= -1) return null;

    const ear = Math.pow(1 + periodicRate, periods) - 1;
    return Number.isFinite(ear) && ear > -1 ? ear : null;
}

/**
 * Updates every rate-matrix field from an Effective Annual Rate.
 *
 * @param {number} ear
 * @param {string | null} excludeId
 */
function updateMatrix(ear, excludeId = null) {
    for (const [id, input] of Object.entries(MATRIX_INPUTS)) {
        if (id === excludeId) continue;

        const [, type, period] = id.match(/^(nominal|effective_period)_(Daily|Monthly|Quarterly|Annual)$/);
        const periods = MAPPING[period];
        const effectivePeriodRate = Math.pow(1 + ear, 1 / periods) - 1;

        const result = type === 'effective_period'
            ? effectivePeriodRate * 100
            : effectivePeriodRate * periods * 100;

        input.value = result.toFixed(6);
    }
}

/**
 * Solves the Effective Annual Rate from PV, FV, and time.
 *
 * @returns {number | null}
 */
function solveForEar(principal, futureValue, timeInYears) {
    if (
        principal <= 0 ||
        futureValue <= 0 ||
        timeInYears <= 0
    ) {
        return null;
    }

    const ear = Math.pow(futureValue / principal, 1 / timeInYears) - 1;
    return Number.isFinite(ear) ? ear : null;
}

/**
 * Applies an EAR obtained from a user-edited value to the rate matrix.
 */
function applySolvedEar(ear) {
    if (ear === null || ear <= -1 || !Number.isFinite(ear)) {
        currentEar = null;
        clearRateMatrix();
        setImpliedEar(null);
        return;
    }

    currentEar = ear;
    updateMatrix(ear);
    setImpliedEar(ear);
}

// --- Calculation flows ---

/**
 * Calculates FV and interest using the current EAR.
 *
 * @param {'principal' | 'futureValue'} keep
 */
function calculateFromRate(keep = 'principal') {
    const principal = readNumber(principalAmountInput);
    const timeInYears = getTimeInYears();

    if (principal === null || principal <= 0 || timeInYears === null || currentEar === null) {
        setImpliedEar(null);
        return;
    }

    const growthFactor = getGrowthFactor(currentEar, timeInYears);
    if (growthFactor === null) {
        setImpliedEar(null);
        return;
    }

    let futureValue;

    if (keep === 'futureValue') {
        // A rate change must preserve the FV that was displayed before the edit.
        futureValue = readNumber(futureValueInput);

        if (futureValue === null || futureValue <= 0) {
            futureValue = principal * growthFactor;
        }

        const newPrincipal = futureValue / growthFactor;
        if (!Number.isFinite(newPrincipal) || newPrincipal <= 0) {
            setImpliedEar(null);
            return;
        }

        principalAmountInput.value = formatAmount(newPrincipal);
    } else {
        futureValue = principal * growthFactor;
    }

    futureValueInput.value = formatAmount(futureValue);
    setInterest(readNumber(principalAmountInput), futureValue);
    setImpliedEar(null);
}

/**
 * Uses the entered FV to solve for EAR, keeping principal fixed.
 */
function handleFutureValueInput() {
    const principal = readNumber(principalAmountInput);
    const futureValue = readNumber(futureValueInput);
    const timeInYears = getTimeInYears();

    if (
        principal === null || principal <= 0 ||
        futureValue === null || futureValue <= 0 ||
        timeInYears === null
    ) {
        interestEarnedInput.value = '';
        setImpliedEar(null);
        return;
    }

    setInterest(principal, futureValue);

    const ear = solveForEar(principal, futureValue, timeInYears);
    applySolvedEar(ear);
}

/**
 * Uses the entered interest amount to calculate the other amount, then solves EAR.
 */
function handleInterestInput() {
    const interest = readNumber(interestEarnedInput);
    const principal = readNumber(principalAmountInput);
    const futureValue = readNumber(futureValueInput);
    const timeInYears = getTimeInYears();

    if (
        interest === null ||
        principal === null || principal <= 0 ||
        futureValue === null || futureValue <= 0 ||
        timeInYears === null
    ) {
        setImpliedEar(null);
        return;
    }

    let newPrincipal = principal;
    let newFutureValue = futureValue;

    if (interestEditModeInput.value === 'principal') {
        // Keep PV fixed: FV = PV + interest.
        newFutureValue = principal + interest;
    } else {
        // Keep FV fixed: PV = FV - interest.
        newPrincipal = futureValue - interest;
    }

    if (
        !Number.isFinite(newPrincipal) || newPrincipal <= 0 ||
        !Number.isFinite(newFutureValue) || newFutureValue <= 0
    ) {
        setImpliedEar(null);
        return;
    }

    principalAmountInput.value = formatAmount(newPrincipal);
    futureValueInput.value = formatAmount(newFutureValue);

    const ear = solveForEar(newPrincipal, newFutureValue, timeInYears);
    applySolvedEar(ear);
}

/**
 * Handles a rate-matrix edit. The selected rate becomes the source of truth.
 */
function handleRateInput(inputId) {
    const ear = calculateEffectiveAnnualRate(inputId);

    if (ear === null || !Number.isFinite(ear)) {
        currentEar = null;
        clearRateMatrix(inputId);
        setImpliedEar(null);
        return;
    }

    currentEar = ear;
    updateMatrix(ear, inputId);

    calculateFromRate(rateEditModeInput.value);
}

/**
 * A time-horizon change keeps the principal and current rate fixed.
 * If the previous operation was a rate/interest solve, the current EAR is
 * already available in the matrix state and is used for the new horizon.
 */
function handleTimeChange() {
    calculateFromRate('principal');
}

// --- Initial setup ---

principalAmountInput.value = formatAmount(1000);
timeValueInput.value = '1';
document.getElementById('timeUnitYears').checked = true;

const initialRateId = 'nominal_Annual';
MATRIX_INPUTS[initialRateId].value = '5';
currentEar = calculateEffectiveAnnualRate(initialRateId);
updateMatrix(currentEar, initialRateId);
calculateFromRate('principal');
