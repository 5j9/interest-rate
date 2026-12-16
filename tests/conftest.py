import typing
from collections.abc import Generator

import pytest
from playwright.sync_api import Browser, Page, sync_playwright


@pytest.fixture(scope='session')
def browser() -> Generator[Browser, object]:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel='chrome',
            headless=True,
        )
        yield browser
        browser.close()


@pytest.fixture
def page(browser: Browser) -> typing.Generator[Page, object]:
    page = browser.new_page()
    yield page
    page.close()
