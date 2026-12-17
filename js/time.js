// @ts-check
import { timeValueInput, readNumber } from './dom.js';

/**
 * @returns {number | null} Time horizon in years, or null if invalid/empty.
 */
export function getTimeInYears() {
    const value = readNumber(timeValueInput);
    if (value === null || value <= 0) return null;

    const selectedUnit = /** @type {HTMLInputElement | null} */ (
        document.querySelector('input[name="timeUnit"]:checked')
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

/**
 * @param {number} timeInYears
 */
export function setTimeInYears(timeInYears) {
    const selectedUnit = /** @type {HTMLInputElement | null} */ (
        document.querySelector('input[name="timeUnit"]:checked')
    )?.value;

    /** @type {number} */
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