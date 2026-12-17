import {
    PERIOD_NAMES,
    RATE_TYPES,
    calculateEffectiveAnnualRate,
    updateMatrix,
    solveForEar,
} from './rates.js';
import {
    calculateFutureValue,
    calculatePrincipalAmount,
    calculateTimeHorizon,
    calculateFromInterest,
} from './calculator.js';

// --- DOM references ---

const principalAmountInput = document.getElementById('principalAmount');
const timeValueInput = document.getElementById('timeValue');
const timeUnitInputs = document.querySelectorAll('input[name="timeUnit"]');
const futureValueInput = document.getElementById('futureValue');
const interestEarnedInput = document.getElementById('interestEarned');
const impliedEarSpan = document.getElementById('impliedEar');

const calculationOptions = document.getElementById('calculationOptions');
const interestCalculationOptions = document.getElementById('interestCalculationOptions');

const MATRIX_INPUTS = Object.create(null);

// --- Calculation state ---

let currentEar = 0.05;

// The normal calculation target.
let calculationTarget = 'futureValue';

// Interest Earned has two independent targets.
let interestAmountTarget = 'futureValue';
let interestUpdateTarget = 'rate';

// The target corresponding to the field currently being edited.
let activeInputTarget = null;

// Whether the user is editing Interest Earned.
let interestMode = false;

// --- Formatting and parsing ---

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

function setImpliedEar(ear) {
    impliedEarSpan.textContent =
        ear === null || !Number.isFinite(ear)
            ? 'N/A'
            : `${(ear * 100).toFixed(4)}%`;
}

function setInterest(principal, futureValue) {
    if (
        principal === null || principal <= 0 ||
        futureValue === null || futureValue <= 0
    ) {
        interestEarnedInput.value = '';
        return;
    }

    interestEarnedInput.value = formatAmount(futureValue - principal);
}

// --- Time handling ---

function getTimeInYears() {
    const value = readNumber(timeValueInput);
    if (value === null || value <= 0) return null;

    const selectedUnit = document.querySelector(
        'input[name="timeUnit"]:checked',
    )?.value;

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

function setTimeInYears(timeInYears) {
    const selectedUnit = document.querySelector(
        'input[name="timeUnit"]:checked',
    )?.value;

    let value;

    switch (selectedUnit) {
        case 'days':
            value = timeInYears * 365;
            break;
        case 'months':
            value = timeInYears * 12;
            break;
        case 'years':
        default:
            value = timeInYears;
    }

    timeValueInput.value = String(value);
}

// --- Rate matrix setup ---

for (const period of PERIOD_NAMES) {
    for (const type of RATE_TYPES) {
        const id = `${type}_${period}`;
        const input = document.getElementById(id);

        if (!input) continue;

        MATRIX_INPUTS[id] = input;
        input.addEventListener('input', () => handleRateInput(id));
        input.addEventListener('focus', () => setActiveInput('rate'));
    }
}

function clearRateMatrix(excludeId = null) {
    for (const [id, input] of Object.entries(MATRIX_INPUTS)) {
        if (id !== excludeId) input.value = '';
    }
}

function applySolvedEar(ear) {
    if (ear === null || ear <= -1 || !Number.isFinite(ear)) {
        currentEar = null;
        clearRateMatrix();
        setImpliedEar(null);
        return;
    }

    currentEar = ear;
    updateMatrix(MATRIX_INPUTS, ear);
    setImpliedEar(ear);
}

// --- Toggle buttons ---

function renderCalculationOptions() {
    calculationOptions.hidden = interestMode;
    interestCalculationOptions.hidden = !interestMode;

    for (const button of calculationOptions.querySelectorAll('[data-target]')) {
        const target = button.dataset.target;

        button.setAttribute(
            'aria-pressed',
            String(target === calculationTarget),
        );

        button.disabled = target === activeInputTarget;
    }

    for (const button of interestCalculationOptions.querySelectorAll('[data-target]')) {
        const target = button.dataset.target;
        const group = button.parentElement;

        const selected = group.dataset.group === 'amount'
            ? target === interestAmountTarget
            : target === interestUpdateTarget;

        button.setAttribute('aria-pressed', String(selected));
        button.disabled = false;
    }
}

function setActiveInput(target) {
    activeInputTarget = target;
    renderCalculationOptions();
}

function setCalculationTarget(target) {
    calculationTarget = target;
    renderCalculationOptions();
    calculateForTarget(calculationTarget);
}

calculationOptions.addEventListener('click', event => {
    const button = event.target.closest('button[data-target]');
    if (!button || button.disabled) return;

    setCalculationTarget(button.dataset.target);
});

interestCalculationOptions.addEventListener('click', event => {
    const button = event.target.closest('button[data-target]');
    if (!button) return;

    const group = button.parentElement;

    if (group.dataset.group === 'amount') {
        interestAmountTarget = button.dataset.target;
    } else {
        interestUpdateTarget = button.dataset.target;
    }

    renderCalculationOptions();
    handleInterestInput();
});

// --- Interest Earned mode ---

function enterInterestMode() {
    interestMode = true;
    activeInputTarget = null;
    renderCalculationOptions();
}

function leaveInterestMode(event) {
    const nextTarget = event.relatedTarget;

    // Keep the options visible while moving between the input and its buttons.
    if (
        nextTarget === interestEarnedInput ||
        interestCalculationOptions.contains(nextTarget)
    ) {
        return;
    }

    interestMode = false;
    renderCalculationOptions();
}

interestEarnedInput.addEventListener('focus', enterInterestMode);
interestEarnedInput.addEventListener('focusout', leaveInterestMode);
interestCalculationOptions.addEventListener('focusout', leaveInterestMode);

// --- Normal calculation flow ---

function getFallbackTarget(editedTarget) {
    switch (editedTarget) {
        case 'principalAmount':
            return 'futureValue';
        case 'futureValue':
            return 'principalAmount';
        case 'rate':
        case 'time':
            return 'futureValue';
        default:
            return 'futureValue';
    }
}

function handleNormalInput(editedTarget) {
    if (calculationTarget === editedTarget) {
        calculationTarget = getFallbackTarget(editedTarget);
    }

    renderCalculationOptions();
    calculateForTarget(calculationTarget);
}

function clearCalculationResult() {
    interestEarnedInput.value = '';
    setImpliedEar(null);
}

function calculateForTarget(target) {
    const principal = readNumber(principalAmountInput);
    const futureValue = readNumber(futureValueInput);
    const timeInYears = getTimeInYears();

    if (timeInYears === null) {
        clearCalculationResult();
        return;
    }

    let result;

    switch (target) {
        case 'futureValue':
            if (principal === null || principal <= 0) {
                clearCalculationResult();
                return;
            }

            result = calculateFutureValue(principal, currentEar, timeInYears);
            if (result === null) {
                clearCalculationResult();
                return;
            }

            futureValueInput.value = formatAmount(result);
            break;

        case 'principalAmount':
            if (futureValue === null || futureValue <= 0) {
                clearCalculationResult();
                return;
            }

            result = calculatePrincipalAmount(futureValue, currentEar, timeInYears);
            if (result === null) {
                clearCalculationResult();
                return;
            }

            principalAmountInput.value = formatAmount(result);
            break;

        case 'rate':
            if (
                principal === null || principal <= 0 ||
                futureValue === null || futureValue <= 0
            ) {
                clearCalculationResult();
                return;
            }

            result = calculateRateFromAmounts(principal, futureValue, timeInYears);
            if (result === null) {
                clearCalculationResult();
                return;
            }

            applySolvedEar(result);
            break;

        case 'time':
            if (
                principal === null || principal <= 0 ||
                futureValue === null || futureValue <= 0
            ) {
                clearCalculationResult();
                return;
            }

            result = calculateTimeHorizon(principal, futureValue, currentEar);
            if (result === null) {
                clearCalculationResult();
                return;
            }

            setTimeInYears(result);
            break;

        default:
            return;
    }

    setInterest(
        readNumber(principalAmountInput),
        readNumber(futureValueInput),
    );

    if (target !== 'rate') {
        setImpliedEar(null);
    }
}

function calculateRateFromAmounts(principal, futureValue, timeInYears) {
    return solveForEar(principal, futureValue, timeInYears);
}

// --- Interest Earned calculation ---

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

    const result = calculateFromInterest({
        interest,
        principal,
        futureValue,
        timeInYears,
        ear: currentEar,
        amountTarget: interestAmountTarget,
        updateTarget: interestUpdateTarget,
    });

    if (result === null) {
        setImpliedEar(null);
        return;
    }

    principalAmountInput.value = formatAmount(result.principal);
    futureValueInput.value = formatAmount(result.futureValue);

    if (interestUpdateTarget === 'rate') {
        applySolvedEar(result.ear);
    } else {
        currentEar = result.ear;
        setTimeInYears(result.timeInYears);
        updateMatrix(MATRIX_INPUTS, currentEar);
        setImpliedEar(null);
    }
}

// --- Input event handlers ---

principalAmountInput.addEventListener('input', () => {
    handleNormalInput('principalAmount');
});
principalAmountInput.addEventListener('focus', () => setActiveInput('principalAmount'));

futureValueInput.addEventListener('input', () => {
    handleNormalInput('futureValue');
});
futureValueInput.addEventListener('focus', () => setActiveInput('futureValue'));

timeValueInput.addEventListener('input', () => {
    handleNormalInput('time');
});
timeValueInput.addEventListener('focus', () => setActiveInput('time'));

timeUnitInputs.forEach(input => {
    input.addEventListener('change', () => handleNormalInput('time'));
});

interestEarnedInput.addEventListener('input', handleInterestInput);

function handleRateInput(inputId) {
    const input = MATRIX_INPUTS[inputId];
    const [, type, period] =
        inputId.match(/^(nominal|effective_period)_(Daily|Monthly|Quarterly|Annual)$/);

    const ear = calculateEffectiveAnnualRate(input, type, period);

    if (ear === null) {
        currentEar = null;
        clearRateMatrix(inputId);
        setImpliedEar(null);
        return;
    }

    currentEar = ear;
    updateMatrix(MATRIX_INPUTS, ear, inputId);

    handleNormalInput('rate');
}

// --- Amount formatting ---

[principalAmountInput, futureValueInput, interestEarnedInput]
    .forEach(input => {
        input.addEventListener('blur', () => {
            const value = readNumber(input);
            if (value !== null) input.value = formatAmount(value);
        });
    });

// --- Initial setup ---

principalAmountInput.value = formatAmount(100);
timeValueInput.value = '1';
document.getElementById('timeUnitYears').checked = true;

const initialRateId = 'nominal_Annual';
MATRIX_INPUTS[initialRateId].value = '5';

currentEar = calculateEffectiveAnnualRate(
    MATRIX_INPUTS[initialRateId],
    'nominal',
    'Annual',
);

updateMatrix(MATRIX_INPUTS, currentEar, initialRateId);
renderCalculationOptions();
calculateForTarget(calculationTarget);
