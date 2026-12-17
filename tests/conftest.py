import typing
from collections.abc import Generator
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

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


@pytest.fixture(scope='session')
def base_url() -> Generator[str, object]:
    project_dir = Path(__file__).parents[1]
    handler = partial(SimpleHTTPRequestHandler, directory=project_dir)

    server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        yield f'http://127.0.0.1:{server.server_port}'
    finally:
        server.shutdown()
        thread.join()
        server.server_close()


@pytest.fixture
def page(browser: Browser) -> typing.Generator[Page, object]:
    page = browser.new_page()
    page.set_default_timeout(1000)
    yield page
    page.close()
