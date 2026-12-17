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
import {
    principalAmountInput,
    timeValueInput,
    timeUnitInputs,
    futureValueInput,
    interestEarnedInput,
    calculationOptions,
    interestCalculationHint,
    MATRIX_INPUTS,
    formatAmount,
    readNumber,
    setImpliedEar,
    setInterest,
} from './dom.js';
import { getTimeInYears, setTimeInYears } from './time.js';

// --- Calculation state ---

let currentEar = 0.05;
let calculationTarget = 'futureValue';
let interestAmountTarget = 'futureValue';
let interestUpdateTarget = 'rate';
let activeInputTarget = null;
let interestMode = false;

// --- Rate matrix setup ---

for (const period of PERIOD_NAMES) {
    for (const type of RATE_TYPES) {
        const id = `${type}_${period}`;
        const input = document.getElementById(id);

        if (!input) continue;

        MATRIX_INPUTS[id] = input;
        input.addEventListener('input', () => handleRateInput(id));
        input.addEventListener('focus', () => setActiveInput('rate'));
        input.addEventListener('focusout', () => clearActiveInput('rate'));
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
    interestCalculationHint.hidden = !interestMode;

    for (const button of calculationOptions.querySelectorAll('[data-target]')) {
        const target = button.dataset.target;

        const selected = interestMode
            ? target === interestAmountTarget ||
            target === interestUpdateTarget
            : target === calculationTarget;

        button.setAttribute('aria-pressed', String(selected));
        button.disabled = !interestMode && target === activeInputTarget;
    }
}

function clearActiveInput(target) {
    if (activeInputTarget !== target) return;
    activeInputTarget = null;
    renderCalculationOptions();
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

    const target = button.dataset.target;

    if (!interestMode) {
        setCalculationTarget(target);
        return;
    }

    if (target === 'futureValue' || target === 'principalAmount') {
        interestAmountTarget = target;
    } else if (target === 'rate' || target === 'time') {
        interestUpdateTarget = target;
    } else {
        return;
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

    if (
        nextTarget === interestEarnedInput ||
        calculationOptions.contains(nextTarget)
    ) {
        return;
    }

    interestMode = false;
    renderCalculationOptions();
}

interestEarnedInput.addEventListener('focus', enterInterestMode);
interestEarnedInput.addEventListener('focusout', leaveInterestMode);
calculationOptions.addEventListener('focusout', leaveInterestMode);

principalAmountInput.addEventListener('focusout', () => {
    clearActiveInput('principalAmount');
});
futureValueInput.addEventListener('focusout', () => {
    clearActiveInput('futureValue');
});
timeValueInput.addEventListener('focusout', () => {
    clearActiveInput('time');
});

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
    const targetWasEdited = calculationTarget === editedTarget;

    if (targetWasEdited) {
        calculationTarget = getFallbackTarget(editedTarget);
    }

    renderCalculationOptions();
    calculateForTarget(calculationTarget, targetWasEdited);
}

function clearCalculationResult() {
    interestEarnedInput.value = '';
    setImpliedEar(null);
}

function hasValidTimeHorizon(timeInYears, target, clearInvalidResult) {
    if (timeInYears !== null) return true;

    if (clearInvalidResult) {
        if (target === 'futureValue') {
            futureValueInput.value = '';
        } else if (target === 'principalAmount') {
            principalAmountInput.value = '';
        }
    }

    clearCalculationResult();
    return false;
}

function calculateForTarget(target, clearInvalidResult = false) {
    const principal = readNumber(principalAmountInput);
    const futureValue = readNumber(futureValueInput);
    const timeInYears = getTimeInYears();

    let result;

    switch (target) {
        case 'futureValue':
            if (!hasValidTimeHorizon(timeInYears, target, clearInvalidResult)) {
                return;
            }

            if (principal === null || principal <= 0) {
                clearCalculationResult();
                return;
            }

            result = calculateFutureValue(principal, currentEar, timeInYears);
            if (result === null) {
                futureValueInput.value = '';
                clearCalculationResult();
                return;
            }

            futureValueInput.value = formatAmount(result);
            break;

        case 'principalAmount':
            if (!hasValidTimeHorizon(timeInYears, target, clearInvalidResult)) {
                return;
            }

            if (futureValue === null || futureValue <= 0) {
                clearCalculationResult();
                return;
            }

            result = calculatePrincipalAmount(futureValue, currentEar, timeInYears);
            if (result === null) {
                principalAmountInput.value = '';
                clearCalculationResult();
                return;
            }

            principalAmountInput.value = formatAmount(result);
            break;

        case 'rate':
            if (!hasValidTimeHorizon(timeInYears, target, clearInvalidResult)) {
                return;
            }

            if (
                principal === null || principal <= 0 ||
                futureValue === null || futureValue <= 0
            ) {
                clearCalculationResult();
                return;
            }

            result = solveForEar(principal, futureValue, timeInYears);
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
                timeValueInput.value = '';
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
        handleNormalInput('rate');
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
