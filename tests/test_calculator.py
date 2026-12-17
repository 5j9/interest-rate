from collections.abc import Generator
from math import log, log1p

from playwright.sync_api import Page
from pytest import approx, fixture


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
        '#interestCalculationOptions [data-group="amount"] '
        'button[data-target="principalAmount"]'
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
        '#interestCalculationOptions [data-group="amount"] '
        'button[data-target="principalAmount"]'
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
        '#interestCalculationOptions [data-group="amount"] '
        'button[data-target="principalAmount"]'
    ).click()

    page.locator(
        '#interestCalculationOptions [data-group="update"] '
        'button[data-target="time"]'
    ).click()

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

    page.locator(
        '#interestCalculationOptions [data-group="update"] '
        'button[data-target="time"]'
    ).click()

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
        '#interestCalculationOptions [data-group="amount"] '
        'button[data-target="principalAmount"]'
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


def test_interest_options_remain_visible_when_focused(
    page: Page,
) -> None:
    interest = page.locator('#interestEarned')
    options = page.locator('#interestCalculationOptions')

    interest.focus()
    assert options.is_visible()

    page.locator(
        '#interestCalculationOptions [data-group="amount"] '
        'button[data-target="principalAmount"]'
    ).focus()

    assert options.is_visible()


def test_interest_options_hide_when_focus_leaves_group(
    page: Page,
) -> None:
    page.locator('#interestEarned').focus()

    options = page.locator('#interestCalculationOptions')
    assert options.is_visible()

    page.locator('#principalAmount').focus()

    assert not options.is_visible()


def test_calculation_targets_persist_when_switching_modes(
    page: Page,
) -> None:
    # Select principal as the normal calculation target.
    page.locator('#timeValue').focus()
    page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    ).click()

    # Enter Interest Earned mode and change its amount target.
    interest = page.locator('#interestEarned')
    interest.focus()

    page.locator(
        '#interestCalculationOptions [data-group="amount"] '
        'button[data-target="principalAmount"]'
    ).click()

    # Leave Interest Earned mode.
    page.locator('#principalAmount').focus()

    assert page.locator('#interestCalculationOptions').is_hidden()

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


def test_interest_calculation_options_have_one_pressed_target_per_group(
    page: Page,
) -> None:
    page.locator('#interestEarned').focus()

    for group, target in [('amount', 'principalAmount'), ('update', 'time')]:
        options = page.locator(
            f'#interestCalculationOptions [data-group="{group}"]'
        )

        assert options.locator('button[aria-pressed="true"]').count() == 1

        options.locator(f'button[data-target="{target}"]').click()

        assert options.locator('button[aria-pressed="true"]').count() == 1
        assert (
            options.locator('button[aria-pressed="true"]').get_attribute(
                'data-target'
            )
            == target
        )


def test_calculation_toggles_support_keyboard_activation(
    page: Page,
) -> None:
    # Normal calculation group: Enter.
    normal_target = page.locator(
        '#calculationOptions button[data-target="principalAmount"]'
    )
    normal_target.focus()
    normal_target.press('Enter')

    assert normal_target.get_attribute('aria-pressed') == 'true'

    # Interest Earned amount group: Space.
    page.locator('#interestEarned').focus()

    amount_target = page.locator(
        '#interestCalculationOptions [data-group="amount"] '
        'button[data-target="principalAmount"]'
    )
    amount_target.focus()
    amount_target.press('Space')

    assert amount_target.get_attribute('aria-pressed') == 'true'

    # Interest Earned update group: Enter.
    update_target = page.locator(
        '#interestCalculationOptions [data-group="update"] '
        'button[data-target="time"]'
    )
    update_target.focus()
    update_target.press('Enter')

    assert update_target.get_attribute('aria-pressed') == 'true'
