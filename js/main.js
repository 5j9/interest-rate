// @ts-check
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

/** @type {number | null} */
let currentEar = 0.05;

/**
 * @typedef {'futureValue' | 'principalAmount' | 'rate' | 'time'} CalculationTarget
 */

/**
 * @typedef {'principalAmount' | 'futureValue'} AmountTarget
 */

/**
 * @typedef {'rate' | 'time'} UpdateTarget
 */

/** @type {CalculationTarget} */
let calculationTarget = 'futureValue';

/** @type {AmountTarget} */
let interestAmountTarget = 'futureValue';

/** @type {UpdateTarget} */
let interestUpdateTarget = 'rate';

/** @type {CalculationTarget | null} */
let activeInputTarget = null;

/** @type {boolean} */
let interestMode = false;

// --- Rate matrix setup ---

for (const period of PERIOD_NAMES) {
    for (const type of RATE_TYPES) {
        const id = `${type}_${period}`;
        const input = document.getElementById(id);

        if (!(input instanceof HTMLInputElement)) continue;

        MATRIX_INPUTS[id] = input;
        input.addEventListener('input', () => handleRateInput(id));
        input.addEventListener('focus', () => setActiveInput('rate'));
        input.addEventListener('focusout', () => clearActiveInput('rate'));
    }
}

/**
 * @param {string | null} [excludeId]
 */
function clearRateMatrix(excludeId = null) {
    for (const [id, input] of Object.entries(MATRIX_INPUTS)) {
        if (id !== excludeId) input.value = '';
    }
}

/**
 * @param {number | null} ear
 */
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

    for (const el of calculationOptions.querySelectorAll('[data-target]')) {
        if (!(el instanceof HTMLButtonElement)) continue;

        const target = el.dataset.target;
        if (!isCalculationTarget(target)) continue;

        const selected = interestMode
            ? target === interestAmountTarget ||
            target === interestUpdateTarget
            : target === calculationTarget;

        el.setAttribute('aria-pressed', String(selected));
        el.disabled = !interestMode && target === activeInputTarget;
    }
}

/**
 * @param {CalculationTarget} target
 */
function clearActiveInput(target) {
    if (activeInputTarget !== target) return;
    activeInputTarget = null;
    renderCalculationOptions();
}

/**
 * @param {CalculationTarget} target
 */
function setActiveInput(target) {
    activeInputTarget = target;
    renderCalculationOptions();
}

/**
 * @param {CalculationTarget} target
 */
function setCalculationTarget(target) {
    calculationTarget = target;
    renderCalculationOptions();
    calculateForTarget(calculationTarget);
}

/**
 * @param {string | undefined} target
 * @returns {target is CalculationTarget}
 */
function isCalculationTarget(target) {
    return (
        target === 'futureValue' ||
        target === 'principalAmount' ||
        target === 'rate' ||
        target === 'time'
    );
}

calculationOptions.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;

    const button = event.target.closest('button[data-target]');
    if (!(button instanceof HTMLButtonElement) || button.disabled) return;

    const target = button.dataset.target;
    if (!isCalculationTarget(target)) return;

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

/**
 * @param {FocusEvent} event
 */
function leaveInterestMode(event) {
    const nextTarget = event.relatedTarget;
    const nextNode = nextTarget instanceof Node ? nextTarget : null;

    if (
        nextNode === interestEarnedInput ||
        (nextNode !== null && calculationOptions.contains(nextNode))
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

/**
 * @param {CalculationTarget} editedTarget
 * @returns {CalculationTarget}
 */
function getFallbackTarget(editedTarget) {
    switch (editedTarget) {
        case 'principalAmount':
            return 'futureValue';
        case 'futureValue':
            return 'principalAmount';
        case 'rate':
        case 'time':
            return 'futureValue';
    }
}

/**
 * @param {CalculationTarget} editedTarget
 */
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

/**
 * @param {number | null} timeInYears
 * @param {CalculationTarget} target
 * @param {boolean} clearInvalidResult
 * @returns {timeInYears is number}
 */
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

/**
 * @param {CalculationTarget} target
 * @param {boolean} [clearInvalidResult]
 */
function calculateForTarget(target, clearInvalidResult = false) {
    const principal = readNumber(principalAmountInput);
    const futureValue = readNumber(futureValueInput);
    const timeInYears = getTimeInYears();

    /** @type {number | null} */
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

/**
 * @param {string} inputId
 */
function handleRateInput(inputId) {
    const input = MATRIX_INPUTS[inputId];
    if (!input) return;

    const match = inputId.match(
        /^(nominal|effective_period)_(Daily|Monthly|Quarterly|Annual)$/,
    );
    if (!match) return;

    const [, type, period] = match;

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

principalAmountInput.value = formatAmount(1000);
timeValueInput.value = '1';

const timeUnitYears = /** @type {HTMLInputElement | null} */ (
    document.getElementById('timeUnitYears')
);
if (timeUnitYears) timeUnitYears.checked = true;

const initialRateId = 'nominal_Annual';
const initialRateInput = MATRIX_INPUTS[initialRateId];

if (!initialRateInput) {
    throw new Error(`Missing rate input: ${initialRateId}`);
}

initialRateInput.value = '5';

currentEar = calculateEffectiveAnnualRate(
    initialRateInput,
    'nominal',
    'Annual',
);

if (currentEar === null) {
    throw new Error('Invalid initial interest rate');
}

updateMatrix(MATRIX_INPUTS, currentEar, initialRateId);

renderCalculationOptions();
calculateForTarget(calculationTarget);
