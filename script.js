const MAPPING = {
    'Daily': 365,
    'Monthly': 12,
    'Quarterly': 4,
    'Annual': 1
};
const MATRIX_INPUTS = {};
const PERIOD_NAMES = ['Daily', 'Monthly', 'Quarterly', 'Annual'];
// All possible input types
const RATE_TYPES = ['nominal', 'effective_period'];

const principalAmountInput = document.getElementById('principalAmount');
const timeValueInput = document.getElementById('timeValue');
const timeUnitInputs = document.querySelectorAll('input[name="timeUnit"]');
const futureValueInput = document.getElementById('futureValue');
const impliedEarSpan = document.getElementById('impliedEar'); // New output
const interestEarnedSpan = document.getElementById('interestEarned'); // New output

let activeInputId = null; // Tracks the ID of the field last modified

// --- Initialization and Setup ---

// 1. Map all inputs and attach event listeners
PERIOD_NAMES.forEach(period => {
    RATE_TYPES.forEach(type => {
        const id = `${type}_${period}`;
        const element = document.getElementById(id);
        if (element) {
            MATRIX_INPUTS[id] = element;
            element.addEventListener('input', (event) => {
                // When a matrix rate changes, clear FV to switch to FV calculation mode
                futureValueInput.value = '';
                // Clear the content of all other rate fields
                clearAllButOne(id);
                activeInputId = id;
                updateAllRates(id);
            });
        }
    });
});

// 2. Setup Future Value / Rate Solver listeners
principalAmountInput.addEventListener('input', solveOrCalculate);
futureValueInput.addEventListener('input', solveOrCalculate); // Listen for FV input changes
timeValueInput.addEventListener('input', solveOrCalculate);
timeUnitInputs.forEach(input => {
    input.addEventListener('change', solveOrCalculate);
});

// --- Core Conversion Functions ---

/**
 * Clears all fields in the matrix except the one being edited.
 * @param {string | null} excludeId - The ID of the input field to keep, or null to clear all.
 */
function clearAllButOne(excludeId) {
    for (const id in MATRIX_INPUTS) {
        if (id !== excludeId) {
            MATRIX_INPUTS[id].value = '';
        }
    }
}

/**
 * Converts the single input rate into the Effective Annual Rate (EAR).
 * @param {string} inputId - The ID of the field that was just edited.
 * @returns {number | null} The Effective Annual Rate (EAR) as a decimal, or null if input is invalid.
 */
function calculateEffectiveAnnualRate(inputId) {
    const inputElement = MATRIX_INPUTS[inputId];
    if (!inputElement) return null;

    const inputValue = parseFloat(inputElement.value);
    if (isNaN(inputValue) || inputValue < 0) return null;

    const rate = inputValue / 100;
    const parts = inputId.split('_');

    let type = parts[0];
    let period = parts[parts.length - 1];

    if (parts[1] === 'period') type = 'effective_period';

    const m = MAPPING[period];

    if (type === 'effective_period') {
        // EAR = (1 + r_period)^m - 1
        return Math.pow(1 + rate, m) - 1;
    } else { // type === 'nominal'
        // EAR = (1 + Nominal_Annual/m)^m - 1
        return Math.pow(1 + rate / m, m) - 1;
    }
}


/**
 * Updates all fields in the matrix based on the calculated EAR.
 * @param {number} earDecimal - The Effective Annual Rate as a decimal.
 * @param {string | null} excludeId - The ID of the field to skip updating, or null/undefined.
 */
function updateMatrix(earDecimal, excludeId) {
    for (const id in MATRIX_INPUTS) {
        if (id === excludeId) continue;

        const parts = id.split('_');
        let type = parts[0];
        let period = parts[parts.length - 1];
        if (parts[1] === 'period') type = 'effective_period';
        const m = MAPPING[period];

        let result;

        if (type === 'effective_period') {
            // r_period = (1 + EAR)^(1/m) - 1
            result = (Math.pow(1 + earDecimal, 1 / m) - 1) * 100;
        } else { // type === 'nominal'
            // Nominal_m = m * [(1 + EAR)^(1/m) - 1] 
            const effectivePeriodRate = Math.pow(1 + earDecimal, 1 / m) - 1;
            result = (effectivePeriodRate * m) * 100;
        }

        MATRIX_INPUTS[id].value = result.toFixed(6); // 6 decimal places for precision
    }
}

/**
 * Main orchestration function when a rate in the matrix is modified.
 * @param {string} inputId - The ID of the field that was just edited.
 */
function updateAllRates(inputId) {
    const ear = calculateEffectiveAnnualRate(inputId);

    if (ear !== null) {
        updateMatrix(ear, inputId);
    } else {
        clearAllButOne(inputId);
    }

    // Recalculate Future Value (it will run in FV Calculator mode)
    solveOrCalculate();
}

// --- Rate Solver Logic ---

/**
 * Calculates the Effective Annual Rate (EAR) given PV, FV, and Time.
 * Formula: EAR = (FV / PV)^(1/t) - 1
 */
function solveForEar(principal, futureValue, timeInYears) {
    if (principal <= 0 || futureValue <= 0 || timeInYears <= 0 || principal > futureValue) {
        return null;
    }
    const base = futureValue / principal;
    const exponent = 1 / timeInYears;
    const earDecimal = Math.pow(base, exponent) - 1;

    return earDecimal;
}

/**
 * Converts time inputs (value and unit) into years.
 */
function getTimeInYears(timeValue) {
    let timeUnit = 'years';
    timeUnitInputs.forEach(input => {
        if (input.checked) {
            timeUnit = input.value;
        }
    });

    switch (timeUnit) {
        case 'days':
            return timeValue / 365;
        case 'months':
            return timeValue / 12;
        case 'years':
        default:
            return timeValue;
    }
}


/**
 * Orchestrates the calculation: Rate Solver OR FV Calculator.
 */
function solveOrCalculate() {
    const principal = parseFloat(principalAmountInput.value || 1000);
    const timeValue = parseFloat(timeValueInput.value || 1);
    const timeInYears = getTimeInYears(timeValue);
    const futureValueInputVal = futureValueInput.value;

    // Basic input validation
    if (isNaN(principal) || principal <= 0 || isNaN(timeValue) || timeValue <= 0) {
        futureValueInput.value = "Invalid Input";
        impliedEarSpan.textContent = "Invalid Input";
        interestEarnedSpan.textContent = "--";
        return;
    }

    if (futureValueInputVal.trim() !== '' && !isNaN(parseFloat(futureValueInputVal))) {
        // --- Mode: Rate Solver (FV is provided) ---

        const futureValue = parseFloat(futureValueInputVal);
        interestEarnedSpan.textContent = (futureValue - principal).toFixed(2);
        const solvedEar = solveForEar(principal, futureValue, timeInYears);

        if (solvedEar !== null) {
            // 1. Update the Implied EAR display
            impliedEarSpan.textContent = (solvedEar * 100).toFixed(4) + '%';

            // 2. Clear the matrix and update all rates based on the solved EAR
            clearAllButOne(null); // Clear all matrix inputs
            updateMatrix(solvedEar, null);
        } else {
            impliedEarSpan.textContent = 'N/A';
            clearAllButOne(null);
            interestEarnedSpan.textContent = "--";
        }

    } else {
        // --- Mode: FV Calculator (FV is empty) ---

        // Determine the active EAR from the last input field, or default to 0.
        let earDecimal = 0;
        if (activeInputId) {
            const calculatedEar = calculateEffectiveAnnualRate(activeInputId);
            if (calculatedEar !== null) {
                earDecimal = calculatedEar;
            }
        }

        // Formula: FV = PV * (1 + EAR)^t
        const futureValue = principal * Math.pow(1 + earDecimal, timeInYears);

        // Format and display FV
        futureValueInput.value = futureValue.toFixed(2);

        // Interest Earned = FV - PV (same definition in both modes)
        interestEarnedSpan.textContent = (futureValue - principal).toFixed(2);

        // Clear Implied EAR when using FV Calculator mode
        impliedEarSpan.textContent = '--';
    }
}

// --- Initial Setup ---

// Set initial default values
principalAmountInput.value = 1000;
timeValueInput.value = 1;
document.getElementById('timeUnitYears').checked = true;

// Initialize with a default rate (e.g., 5% Annual EAR)
const initialRateId = 'nominal_Annual';
document.getElementById(initialRateId).value = 5;
activeInputId = initialRateId;
updateAllRates(initialRateId);