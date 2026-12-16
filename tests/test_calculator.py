from playwright.sync_api import Page
from pytest import approx, fixture


def amount(page: Page, selector: str) -> float:
    value = page.locator(selector).input_value()
    return float(value.replace(',', ''))


@fixture(autouse=True)
def open_calculator(page: Page) -> None:
    from pathlib import Path

    index_html = Path(__file__).parents[1] / 'index.html'
    page.goto(index_html.as_uri())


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
    page.locator('input[name="keepAmount"][value="futureValue"]').check()
    page.locator('#interestEarned').fill('100')

    assert amount(page, '#futureValue') == approx(1050)
    assert amount(page, '#principalAmount') == approx(950)


def test_edit_rate_keep_principal(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('#nominal_Annual').fill('10')

    assert amount(page, '#principalAmount') == approx(1000)
    assert amount(page, '#futureValue') == approx(1100)


def test_edit_rate_keep_future_value(page: Page) -> None:
    page.locator('#principalAmount').fill('1000')
    page.locator('input[name="keepAmount"][value="futureValue"]').check()
    page.locator('#nominal_Annual').fill('10')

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
    page.locator('input[name="keepAmount"][value="futureValue"]').check()
    interest.fill('-100')

    assert amount(page, '#principalAmount') == approx(1000)
    assert amount(page, '#futureValue') == approx(900)
    assert page.locator('#impliedEar').inner_text() == '-10.0000%'


def test_future_value_below_principal_solves_negative_ear(
    page: Page,
) -> None:
    page.locator('#principalAmount').fill('1000')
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
    page.locator('input[name="keepAmount"][value="futureValue"]').check()

    original_future_value = amount(page, '#futureValue')

    page.locator('#timeValue').fill('2')

    assert amount(page, '#futureValue') == approx(original_future_value)
    assert amount(page, '#principalAmount') < 1000
