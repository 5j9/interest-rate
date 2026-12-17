from collections.abc import Generator
from math import log, log1p

from playwright.sync_api import Page
from pytest import approx, fixture, mark


@fixture(autouse=True)
def open_calculator(page: Page, base_url: str) -> Generator[None]:
    page.goto(f'{base_url}/')
    yield


def amount(page: Page, selector: str) -> float:
    value = page.locator(selector).input_value()
    return float(value.replace(',', ''))


def test_initial_calculation(page: Page) -> None:
    assert amount(page, '#principalAmount') == 100
    assert amount(page, '#futureValue') == approx(105)
    assert amount(page, '#interestEarned') == approx(5)


def test_edit_interest_keep_principal(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#interestEarned').fill('100')

    assert amount(page, '#principalAmount') == approx(1000)
    assert amount(page, '#futureValue') == approx(1100)


def test_edit_interest_keep_future_value(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    interest = page.locator('#interestEarned')
    interest.focus()
    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()
    interest.fill('100')

    assert amount(page, '#futureValue') == approx(1050)
    assert amount(page, '#principalAmount') == approx(950)


def test_edit_rate_keep_principal(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#nominal_Annual').fill('10')

    assert amount(page, '#principalAmount') == approx(1000)
    assert amount(page, '#futureValue') == approx(1100)


def test_edit_rate_keep_future_value(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')

    rate = page.locator('#nominal_Annual')
    rate.focus()

    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()

    rate.fill('10')

    assert amount(page, '#futureValue') == approx(1050)
    assert amount(page, '#principalAmount') == approx(
        1050 / 1.1,
        abs=0.005,
    )


def test_edit_principal(page: Page) -> None:
    page.locator('#principalAmount').fill('2000')

    assert amount(page, '#futureValue') == approx(2100)
    assert amount(page, '#interestEarned') == approx(100)


def test_edit_future_value(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')

    page.locator('#calculationOptions button[data-target="rate"]').click()

    page.locator('#futureValue').fill('1200')

    assert amount(page, '#interestEarned') == approx(200)
    assert float(
        page.locator('#impliedEar').inner_text().strip('%')
    ) == approx(20)


def test_change_time_horizon(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#timeValue').fill('2')

    assert amount(page, '#futureValue') == approx(1102.50)


def test_zero_interest(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#nominal_Annual').fill('0')

    assert amount(page, '#futureValue') == approx(1000)
    assert amount(page, '#interestEarned') == approx(0)


def test_negative_interest_keeps_principal(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    interest = page.locator('#interestEarned')

    interest.fill('-100')

    assert amount(page, '#futureValue') == approx(900)
    assert amount(page, '#interestEarned') == approx(-100)
    assert page.locator('#impliedEar').inner_text() == '-10.0000%'


def test_negative_interest_keeps_future_value(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    future_value = page.locator('#futureValue')
    interest = page.locator('#interestEarned')

    future_value.fill('900')
    interest.focus()
    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()
    interest.fill('-100')

    assert amount(page, '#principalAmount') == approx(1000)
    assert amount(page, '#futureValue') == approx(900)
    assert page.locator('#impliedEar').inner_text() == '-10.0000%'


def test_future_value_below_principal_solves_negative_ear(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')

    page.locator('#calculationOptions button[data-target="rate"]').click()

    future_value = page.locator('#futureValue')
    future_value.fill('900')

    assert amount(page, '#interestEarned') == approx(-100)
    assert page.locator('#impliedEar').inner_text() == '-10.0000%'
    assert float(page.locator('#nominal_Annual').input_value()) == approx(-10)


def test_effective_period_rate_of_minus_100_percent_is_rejected(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#effective_period_Annual').fill('-100')

    assert page.locator('#impliedEar').inner_text() == 'N/A'
    assert page.locator('#nominal_Annual').input_value() == ''
    assert page.locator('#effective_period_Annual').input_value() == '-100'


def test_negative_nominal_annual_rate(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#nominal_Annual').fill('-10')

    assert amount(page, '#futureValue') == approx(900)
    assert amount(page, '#interestEarned') == approx(-100)
    assert float(
        page.locator('#effective_period_Annual').input_value()
    ) == approx(-10)
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_nominal_rate_below_minus_100_percent_can_be_valid(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')
    # A nominal monthly rate of -600% means -50% per month.
    page.locator('#nominal_Monthly').fill('-600')

    expected_ear = (1 - 0.5) ** 12 - 1

    assert amount(page, '#futureValue') == approx(
        1000 * (1 - 0.5) ** 12,
        abs=0.01,
    )
    assert float(
        page.locator('#effective_period_Monthly').input_value()
    ) == approx(-50)
    assert float(
        page.locator('#effective_period_Annual').input_value()
    ) == approx(
        expected_ear * 100,
        abs=0.000001,
    )
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_negative_effective_period_rate(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#effective_period_Monthly').fill('-1')

    expected_ear = (1 - 0.01) ** 12 - 1

    assert amount(page, '#futureValue') == approx(
        1000 * (1 - 0.01) ** 12,
        abs=0.01,
    )
    assert float(page.locator('#nominal_Monthly').input_value()) == approx(-12)
    assert float(
        page.locator('#effective_period_Annual').input_value()
    ) == approx(
        expected_ear * 100,
        abs=0.000001,
    )


def test_invalid_nominal_rate_boundary(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#nominal_Monthly').fill('-1200')

    assert page.locator('#nominal_Monthly').input_value() == '-1200'
    assert page.locator('#effective_period_Monthly').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_zero_future_value_is_rejected(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    future_value = page.locator('#futureValue')

    future_value.fill('0')

    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_interest_cannot_reduce_future_value_to_zero(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    interest = page.locator('#interestEarned')

    interest.fill('-1000')

    assert amount(page, '#futureValue') == approx(1050)
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_amounts_are_formatted_on_blur(page: Page) -> None:
    principal = page.locator('#principalAmount')

    principal.fill('1234567.89')
    principal.press('Tab')

    assert principal.input_value() == '1,234,567.89'
    assert page.locator('#futureValue').input_value() == '1,296,296.28'
    assert page.locator('#interestEarned').input_value() == '61,728.39'


def test_amount_input_accepts_thousand_separators(page: Page) -> None:
    principal = page.locator('#principalAmount')

    principal.fill('1,234,567.89')

    assert amount(page, '#principalAmount') == approx(1234567.89)
    assert amount(page, '#futureValue') == approx(1296296.28, abs=0.01)


def test_change_time_horizon_keep_future_value(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')

    time = page.locator('#timeValue')
    time.focus()

    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()

    original_future_value = amount(page, '#futureValue')

    time.fill('2')

    assert amount(page, '#futureValue') == approx(original_future_value)
    assert amount(page, '#principalAmount') < 1000


def test_invalid_future_value_does_not_update_interest_earned(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')

    page.locator('#calculationOptions button[data-target="rate"]').click()

    page.locator('#futureValue').fill('0')

    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_invalid_time_horizon_clears_calculation_result(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')

    principal = amount(page, '#principalAmount')
    future_value = amount(page, '#futureValue')

    page.locator('#timeValue').fill('0')

    assert amount(page, '#principalAmount') == approx(principal)
    assert amount(page, '#futureValue') == approx(future_value)
    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_edit_interest_update_time_horizon(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')

    original_future_value = amount(page, '#futureValue')
    original_ear = float(
        page.locator('#effective_period_Annual').input_value()
    )

    interest = page.locator('#interestEarned')
    interest.focus()

    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()
    page.locator('#calculationOptions button[data-target="time"]').click()

    interest.fill('100')

    assert amount(page, '#futureValue') == approx(original_future_value)
    assert amount(page, '#principalAmount') == approx(
        original_future_value - 100
    )
    assert float(page.locator('#timeValue').input_value()) == approx(
        # ln(F/P) / ln(1 + EAR)
        log(original_future_value / (original_future_value - 100))
        / log1p(original_ear / 100)
    )


def test_edit_interest_update_time_horizon_keep_principal(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')

    original_ear = float(
        page.locator('#effective_period_Annual').input_value()
    )

    interest = page.locator('#interestEarned')
    interest.focus()

    page.locator('#calculationOptions button[data-target="time"]').click()

    interest.fill('200')

    assert amount(page, '#principalAmount') == approx(1000)
    assert amount(page, '#futureValue') == approx(1200)
    assert float(page.locator('#timeValue').input_value()) == approx(
        log(1.2) / log1p(original_ear / 100)
    )


def test_edit_interest_update_rate_keep_principal(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')

    interest = page.locator('#interestEarned')
    interest.focus()
    interest.fill('200')

    assert amount(page, '#principalAmount') == approx(1000)
    assert amount(page, '#futureValue') == approx(1200)
    assert float(
        page.locator('#effective_period_Annual').input_value()
    ) == approx(20)
    assert float(page.locator('#timeValue').input_value()) == approx(1)


def test_edit_interest_update_rate_keep_future_value(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')

    original_future_value = amount(page, '#futureValue')

    interest = page.locator('#interestEarned')
    interest.focus()

    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()

    interest.fill('100')

    assert amount(page, '#futureValue') == approx(original_future_value)
    assert amount(page, '#principalAmount') == approx(
        original_future_value - 100
    )
    assert float(
        page.locator('#effective_period_Annual').input_value()
    ) == approx(
        (original_future_value / (original_future_value - 100) - 1) * 100
    )
    assert float(page.locator('#timeValue').input_value()) == approx(1)


def test_interest_options_remain_visible_when_focused(page: Page) -> None:
    interest = page.locator('#interestEarned')
    hint = page.locator('#interestCalculationHint')
    options = page.locator('#calculationOptions')

    interest.focus()
    assert hint.is_visible()

    options.locator('button[data-target="principalAmount"]').focus()
    assert hint.is_visible()


def test_interest_options_hide_when_focus_leaves_group(
    page: Page,
) -> None:
    page.locator('#interestEarned').focus()

    hint = page.locator('#interestCalculationHint')
    assert hint.is_visible()

    page.locator('#principalAmount').focus()

    assert hint.is_hidden()


def test_calculation_targets_persist_when_switching_modes(
    page: Page,
) -> None:
    # Select principal as the normal calculation target.
    page.locator('#timeValue').focus()
    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()

    # Enter Interest Earned mode and change its amount and update targets.
    interest = page.locator('#interestEarned')
    interest.focus()
    options = page.locator('#calculationOptions')
    options.locator('button[data-target="principalAmount"]').click()
    options.locator('button[data-target="time"]').click()
    assert options.locator('button[aria-pressed="true"]').count() == 2

    # Leave Interest Earned mode.
    page.locator('#principalAmount').focus()

    assert page.locator('#interestCalculationHint').is_hidden()

    # Return to normal mode and check its previous selection.
    page.locator('#timeValue').focus()

    assert (
        page.locator(
            '#calculationOptions button[data-target="principalAmount"]'
        ).get_attribute('aria-pressed')
        == 'true'
    )


def test_normal_calculation_options_have_one_pressed_target(
    page: Page,
) -> None:
    options = page.locator('#calculationOptions')

    assert options.locator('button[aria-pressed="true"]').count() == 1

    page.locator('#timeValue').focus()
    options.locator('button[data-target="principalAmount"]').click()

    assert options.locator('button[aria-pressed="true"]').count() == 1
    assert (
        options.locator('button[aria-pressed="true"]').get_attribute(
            'data-target'
        )
        == 'principalAmount'
    )


def test_interest_calculation_options_have_two_pressed_targets(
    page: Page,
) -> None:
    page.locator('#interestEarned').focus()
    options = page.locator('#calculationOptions')

    assert options.locator('button[aria-pressed="true"]').count() == 2

    for target in ['principalAmount', 'time']:
        options.locator(f'button[data-target="{target}"]').click()
        assert options.locator('button[aria-pressed="true"]').count() == 2

    pressed = options.locator('button[aria-pressed="true"]')
    assert pressed.count() == 2
    assert pressed.nth(0).get_attribute('data-target') == 'principalAmount'
    assert pressed.nth(1).get_attribute('data-target') == 'time'


def test_calculation_toggles_support_keyboard_activation(
    page: Page,
) -> None:
    options = page.locator('#calculationOptions')

    # Normal calculation group: Enter.
    normal_target = options.locator('button[data-target="principalAmount"]')
    normal_target.focus()
    normal_target.press('Enter')

    assert normal_target.get_attribute('aria-pressed') == 'true'

    # Interest Earned mode: Space toggles the amount target.
    page.locator('#interestEarned').focus()

    amount_target = options.locator('button[data-target="principalAmount"]')
    amount_target.focus()
    amount_target.press('Space')

    assert amount_target.get_attribute('aria-pressed') == 'true'

    # Interest Earned mode: Enter toggles the update target.
    update_target = options.locator('button[data-target="time"]')
    update_target.focus()
    update_target.press('Enter')

    assert update_target.get_attribute('aria-pressed') == 'true'


def test_fractional_time_horizon(page: Page) -> None:
    page.locator('#principalAmount').fill('100')
    page.locator('#timeValue').fill('0.5')

    assert page.locator('#futureValue').input_value() == '102.47'


def test_rate_close_to_negative_100_percent(page: Page) -> None:
    page.locator('#nominal_Annual').fill('-99.9')

    assert page.locator('#futureValue').input_value() == '0.10'


def test_overflow_does_not_display_invalid_result(page: Page) -> None:
    page.locator('#timeValue').fill('2000')
    page.locator('#nominal_Annual').fill('100')

    assert page.locator('#futureValue').input_value() == ''
    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_principal_overflow_does_not_display_invalid_result(
    page: Page,
) -> None:
    page.locator('#timeValue').fill('200')
    page.locator('#nominal_Annual').fill('-99.9')

    # Supply a valid Future Value to trigger Principal Amount calculation.
    page.locator('#futureValue').fill('100')

    assert page.locator('#principalAmount').input_value() == ''
    assert page.locator('#interestEarned').input_value() == ''


def test_future_value_overflow_clears_implied_ear(page: Page) -> None:
    page.locator('#calculationOptions button[data-target="rate"]').click()

    assert page.locator('#impliedEar').inner_text() == '5.0000%'

    page.locator('#timeValue').fill('2000')
    page.locator('#nominal_Annual').fill('100')

    assert page.locator('#futureValue').input_value() == ''
    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_invalid_interest_calculation_preserves_amounts(
    page: Page,
) -> None:
    page.locator('#interestEarned').fill('-101')

    assert page.locator('#principalAmount').input_value() == '100.00'
    assert page.locator('#futureValue').input_value() == '105.00'
    assert page.locator('#interestEarned').input_value() == '-101'


def test_interest_cannot_reduce_principal_to_zero(
    page: Page,
) -> None:
    interest = page.locator('#interestEarned')
    interest.focus()

    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()

    interest.fill('105')

    assert amount(page, '#principalAmount') == approx(100)
    assert amount(page, '#futureValue') == approx(105)
    assert interest.input_value() == '105'
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_invalid_rate_clears_dependent_results(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#nominal_Annual').fill('-100')

    assert amount(page, '#principalAmount') == approx(1000)
    assert page.locator('#futureValue').input_value() == ''
    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_invalid_rate_clears_calculated_time_horizon(
    page: Page,
) -> None:
    page.locator('#calculationOptions button[data-target="time"]').click()

    assert page.locator('#timeValue').input_value() != ''

    page.locator('#nominal_Annual').fill('-100')

    assert page.locator('#timeValue').input_value() == ''
    assert page.locator('#interestEarned').input_value() == ''


def test_invalid_rate_clears_calculated_principal(
    page: Page,
) -> None:
    page.locator('#futureValue').fill('105')
    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()

    page.locator('#nominal_Annual').fill('-100')

    assert page.locator('#principalAmount').input_value() == ''
    assert amount(page, '#futureValue') == approx(105)
    assert page.locator('#interestEarned').input_value() == ''


def test_invalid_rate_clears_future_value_when_rate_is_target(
    page: Page,
) -> None:
    page.locator('#calculationOptions button[data-target="rate"]').click()

    page.locator('#nominal_Annual').fill('-100')

    assert amount(page, '#principalAmount') == approx(100)
    assert page.locator('#futureValue').input_value() == ''
    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_calculator_recovers_after_invalid_rate(
    page: Page,
) -> None:
    rate = page.locator('#nominal_Annual')

    rate.fill('-100')
    assert page.locator('#futureValue').input_value() == ''

    rate.fill('5')

    assert amount(page, '#futureValue') == approx(105)
    assert amount(page, '#interestEarned') == approx(5)


def test_invalid_time_clears_future_value_when_time_is_target(
    page: Page,
) -> None:
    page.locator('#calculationOptions button[data-target="time"]').click()

    page.locator('#timeValue').fill('')

    assert page.locator('#futureValue').input_value() == ''
    assert page.locator('#interestEarned').input_value() == ''


def test_changing_time_unit_recalculates_future_value(
    page: Page,
) -> None:
    page.locator('#timeValue').fill('12')
    page.locator('#timeUnitMonths').check()

    assert amount(page, '#futureValue') == approx(105)
    assert amount(page, '#interestEarned') == approx(5)


def test_empty_time_horizon_preserves_existing_future_value(
    page: Page,
) -> None:
    page.locator('#timeValue').fill('')

    assert page.locator('#principalAmount').input_value() == '100.00'
    assert page.locator('#futureValue').input_value() == '105.00'
    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_calculator_recovers_after_empty_time_horizon(
    page: Page,
) -> None:
    time_value = page.locator('#timeValue')

    time_value.fill('')
    time_value.fill('1')

    assert amount(page, '#futureValue') == approx(105)
    assert amount(page, '#interestEarned') == approx(5)


def test_empty_interest_preserves_amounts(
    page: Page,
) -> None:
    page.locator('#interestEarned').fill('')

    assert amount(page, '#principalAmount') == approx(100)
    assert amount(page, '#futureValue') == approx(105)
    assert page.locator('#interestEarned').input_value() == ''
    assert page.locator('#impliedEar').inner_text() == 'N/A'


def test_calculator_recovers_after_empty_interest(
    page: Page,
) -> None:
    interest = page.locator('#interestEarned')

    interest.fill('')
    interest.fill('5')

    assert amount(page, '#principalAmount') == approx(100)
    assert amount(page, '#futureValue') == approx(105)
    assert amount(page, '#interestEarned') == approx(5)


@mark.parametrize(
    ('input_id', 'target'),
    [
        ('principalAmount', 'principalAmount'),
        ('futureValue', 'futureValue'),
        ('timeValue', 'time'),
        ('nominal_Annual', 'rate'),
    ],
)
def test_focused_input_calculation_target_is_disabled(
    page: Page,
    input_id: str,
    target: str,
) -> None:
    options = page.locator('#calculationOptions')
    button = options.locator(f'button[data-target="{target}"]')

    page.locator(f'#{input_id}').focus()

    assert button.is_disabled()

    # A disabled button cannot be activated with the keyboard.
    assert button.get_attribute('aria-pressed') == (
        'true' if target == 'futureValue' else 'false'
    )


def test_interest_options_hide_after_tabbing_out_of_last_toggle(
    page: Page,
) -> None:
    interest = page.locator('#interestEarned')
    hint = page.locator('#interestCalculationHint')
    options = page.locator('#calculationOptions')

    interest.focus()
    assert hint.is_visible()

    last_toggle = options.locator('button').last
    last_toggle.focus()
    assert hint.is_visible()

    last_toggle.press('Tab')

    assert hint.is_hidden()


def test_interest_options_remain_visible_after_shift_tabbing_to_interest(
    page: Page,
) -> None:
    interest = page.locator('#interestEarned')
    hint = page.locator('#interestCalculationHint')
    options = page.locator('#calculationOptions')

    interest.focus()
    options.locator('button').first.focus()

    options.locator('button').first.press('Shift+Tab')

    assert interest.evaluate('(element) => element === document.activeElement')
    assert hint.is_visible()


def test_calculator_recovers_after_invalid_future_value(
    page: Page,
) -> None:
    page.locator('#calculationOptions button[data-target="rate"]').click()

    future_value = page.locator('#futureValue')
    future_value.fill('0')
    assert page.locator('#interestEarned').input_value() == ''

    future_value.fill('120')

    assert amount(page, '#interestEarned') == approx(20)
    assert float(
        page.locator('#impliedEar').inner_text().strip('%')
    ) == approx(20)


def test_calculator_recovers_after_invalid_principal(
    page: Page,
) -> None:
    principal = page.locator('#principalAmount')

    principal.fill('0')
    assert page.locator('#interestEarned').input_value() == ''

    principal.fill('200')

    assert amount(page, '#futureValue') == approx(210)
    assert amount(page, '#interestEarned') == approx(10)


def test_calculator_recovers_after_invalid_principal_when_principal_is_target(
    page: Page,
) -> None:
    options = page.locator('#calculationOptions')
    principal = page.locator('#principalAmount')

    options.locator('button[data-target="principalAmount"]').click()

    principal.fill('0')

    assert principal.input_value() == '0'
    assert amount(page, '#futureValue') == approx(105)
    assert page.locator('#interestEarned').input_value() == ''
    assert (
        options.locator('button[data-target="futureValue"]').get_attribute(
            'aria-pressed'
        )
        == 'true'
    )

    principal.fill('100')

    assert amount(page, '#futureValue') == approx(105)
    assert amount(page, '#interestEarned') == approx(5)


def test_focused_input_target_is_enabled_after_focus_leaves(
    page: Page,
) -> None:
    principal = page.locator('#principalAmount')
    principal_target = page.locator(
        '#calculationOptions [data-target="principalAmount"]',
    )
    future_value_target = page.locator(
        '#calculationOptions [data-target="futureValue"]',
    )

    principal.focus()
    assert principal_target.is_disabled()

    future_value_target.focus()
    assert principal_target.is_enabled()


def test_changing_future_value_recovers_from_invalid_intermediate_value(
    page: Page,
) -> None:
    time_value = page.locator('#timeValue')
    future_value = page.locator('#futureValue')

    page.locator(
        '#calculationOptions [data-target="time"]',
    ).click()

    future_value.fill('1')
    assert time_value.input_value() == ''

    future_value.fill('110')
    assert float(time_value.input_value()) == approx(1.9535, abs=0.0001)
