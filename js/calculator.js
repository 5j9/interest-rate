
import { getGrowthFactor, solveForEar } from './rates.js';

/**
 * Calculates Future Value from principal, EAR, and time.
 *
 * @returns {number | null}
 */
export function calculateFutureValue(principal, ear, timeInYears) {
    if (principal <= 0) return null;

    const growthFactor = getGrowthFactor(ear, timeInYears);
    if (growthFactor === null) return null;

    const futureValue = principal * growthFactor;
    return Number.isFinite(futureValue) && futureValue > 0
        ? futureValue
        : null;
}

/**
 * Calculates Principal Amount from future value, EAR, and time.
 *
 * @returns {number | null}
 */
export function calculatePrincipalAmount(futureValue, ear, timeInYears) {
    if (futureValue <= 0) return null;

    const growthFactor = getGrowthFactor(ear, timeInYears);
    if (growthFactor === null) return null;

    const principal = futureValue / growthFactor;
    return Number.isFinite(principal) && principal > 0
        ? principal
        : null;
}

/**
 * Calculates the time horizon from principal, future value, and EAR.
 *
 * @returns {number | null}
 */
export function calculateTimeHorizon(principal, futureValue, ear) {
    if (
        principal <= 0 ||
        futureValue <= 0 ||
        ear === null ||
        ear <= -1 ||
        ear === 0
    ) {
        return null;
    }

    const timeInYears =
        Math.log(futureValue / principal) / Math.log1p(ear);

    return Number.isFinite(timeInYears) && timeInYears > 0
        ? timeInYears
        : null;
}

/**
 * Calculates the values resulting from an Interest Earned edit.
 *
 * amountTarget determines which amount is calculated:
 * - 'futureValue': keep principal fixed.
 * - 'principalAmount': keep future value fixed.
 *
 * updateTarget determines which other variable is updated:
 * - 'rate': keep time fixed and solve for EAR.
 * - 'time': keep EAR fixed and solve for time.
 *
 * @param {object} options
 * @param {number} options.interest
 * @param {number} options.principal
 * @param {number} options.futureValue
 * @param {number} options.timeInYears
 * @param {number | null} options.ear
 * @param {'futureValue' | 'principalAmount'} options.amountTarget
 * @param {'rate' | 'time'} options.updateTarget
 * @returns {{
 *     principal: number,
 *     futureValue: number,
 *     ear: number,
 *     timeInYears: number
 * } | null}
 */
export function calculateFromInterest({
    interest,
    principal,
    futureValue,
    timeInYears,
    ear,
    amountTarget,
    updateTarget,
}) {
    let newPrincipal = principal;
    let newFutureValue = futureValue;

    if (amountTarget === 'futureValue') {
        newFutureValue = principal + interest;
    } else if (amountTarget === 'principalAmount') {
        newPrincipal = futureValue - interest;
    } else {
        return null;
    }

    if (
        !Number.isFinite(newPrincipal) || newPrincipal <= 0 ||
        !Number.isFinite(newFutureValue) || newFutureValue <= 0
    ) {
        return null;
    }

    if (updateTarget === 'rate') {
        const newEar = solveForEar(
            newPrincipal,
            newFutureValue,
            timeInYears,
        );

        if (newEar === null || newEar <= -1) return null;

        return {
            principal: newPrincipal,
            futureValue: newFutureValue,
            ear: newEar,
            timeInYears,
        };
    }

    if (updateTarget === 'time') {
        const newTime = calculateTimeHorizon(
            newPrincipal,
            newFutureValue,
            ear,
        );

        if (newTime === null) return null;

        return {
            principal: newPrincipal,
            futureValue: newFutureValue,
            ear,
            timeInYears: newTime,
        };
    }

    return null;
}
