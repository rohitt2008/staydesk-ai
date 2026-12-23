"""Browser smoke tests for a temporary local StayDesk server. Uses fictional guest data."""
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

origin = "http://127.0.0.1:" + os.getenv("PORT", "8080")
shots = os.getenv("STAYDESK_SHOTS")


def shot(page, name):
    if shots:
        page.screenshot(path=Path(shots) / (name + ".png"), full_page=True)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


def journey(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(origin, wait_until="load", timeout=30000)
    page.get_by_text("Start call",exact=True).wait_for()
    page.evaluate("document.fonts.ready")

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    def tab(name):
        page.locator("nav").get_by_text(name, exact=True).click()

    def say(text):
        box = page.get_by_label("Message Aira")
        box.fill(text)
        box.press("Enter")
        expect(page.locator(".typing")).to_have_count(0)

    def reply(pattern):
        expect(page.locator(".line:not(.guest) .bubble p").last).to_have_text(re.compile(pattern, re.I))

    shot(page, f"start{width}")
    click("Check dates")
    expect(page.locator(".quote")).to_have_count(3)
    click("Add a guest")
    expect(page.locator(".quote")).to_have_count(1)
    expect(page.locator(".quote")).to_contain_text("15,998")
    click("Remove a guest")
    expect(page.locator(".quote")).to_have_count(3)
    shot(page, f"pick{width}")
    page.locator(".quote").filter(has_text="Deluxe").click()
    reply("9,000")
    click("Riya Shah")
    click("4826")
    reply("confirm")
    shot(page, f"review{width}")
    tab("Dashboard")
    expect(page.locator(".stayRow")).to_have_count(0)
    tab("Receptionist")
    click("Confirm")
    reply("Confirmed!")
    stay_id = page.locator(".receiptFoot button").inner_text()
    assert re.fullmatch(r"AZR-\d{6}", stay_id)
    with page.expect_download() as download:
        page.get_by_text("Add to calendar").click()
    file = download.value
    assert b"BEGIN:VEVENT" in file.path().read_bytes()
    say("Please send towels to room 204")
    reply("housekeeping request")
    tab("Dashboard")
    expect(page.locator(".stayRow b").first).to_have_text(stay_id)
    shot(page, f"dashboard{width}")
    click("Resolve")
    expect(page.get_by_text("Resolved")).to_be_visible()
    page.get_by_label("Search reservations").fill("not-a-guest")
    expect(page.get_by_text("Clear filters")).to_be_visible()
    click("Clear filters")
    page.locator("button.stayRow").click()
    click("Modify stay")
    reply("digits")
    say("4826")
    reply("Verified")
    say("Standard room")
    reply("5,998")
    click("Confirm")
    reply("Updated")
    click("View dashboard")
    expect(page.locator("button.stayRow")).to_contain_text("5,998")
    page.locator("button.stayRow").click()
    click("Cancel stay")
    reply("digits")
    say("4826")
    reply("Cancel AZR")
    click("Confirm")
    reply("Cancelled!")
    click("View dashboard")
    expect(page.locator("button.stayRow")).to_contain_text("Cancelled")
    page.locator(".property > button").click()
    page.get_by_text("Pinecrest Lodge", exact=False).click()
    expect(page.locator("button.stayRow")).to_have_count(0)
    tab("Receptionist")
    shot(page, f"lodge{width}")
    page.locator(".room").last.click()
    expect(page.locator(".quote").first).to_contain_text("18,400")
    page.keyboard.press("Escape")
    click("English")
    page.get_by_text("हिन्दी").click()
    click("कमरा देखें")
    reply("किराया")
    assert not errors, errors
    page.close()
    print("Guest and operator flows passed at width", width)


def voice(browser):
    """Mock only browser audio hardware, leaving the app and API intact."""
    page = browser.new_page()
    page.set_default_timeout(10000)
    page.add_init_script("""
      window.SpeechRecognition=class{
        constructor(){window.mic=this}
        start(){this.onstart()}
        abort(){this.onend()}
        transcript(s){this.onresult({resultIndex:0, results:[{isFinal:true,0:{transcript:s}}]})}
      };
      window.SpeechSynthesisUtterance=class{constructor(s){this.text=s}};
      Object.defineProperty(window,'speechSynthesis',{value:{
        getVoices:()=>[],cancel:()=>{window.stops=(window.stops||0)+1},
        speak:u=>{window.lastSpoken=u.text;u.onstart()}
      }})
    """)
    page.goto(origin)
    page.get_by_role("button", name="Start call").click()
    expect(page.locator(".identity p")).to_have_text("Speaking")
    page.evaluate("""()=>{
      mic.onspeechstart();mic.transcript('Deluxe room for two adults this weekend')
      mic.transcript('Actually we are three guests')
    }""")
    expect(page.locator(".choices button").first).to_contain_text("15,998")
    assert "Family Suite" in page.evaluate("window.lastSpoken")
    assert page.evaluate("window.stops") >= 2
    page.get_by_label("Mute microphone").click()
    page.evaluate("mic.transcript('Family Suite')")
    expect(page.locator(".guest")).to_have_count(2)
    page.get_by_role("button", name="End call").click()
    expect(page.get_by_text("Available",exact=True)).to_be_visible()
    page.close()
    print("Simulated voice interruption, rapid correction and mute passed")


if __name__ == "__main__":
    with sync_playwright() as runner:
        chromium = runner.chromium.launch(executable_path=os.getenv("STAYDESK_CHROME"))
        journey(chromium, 1366, 900)
        journey(chromium, 375, 812)
        voice(chromium)
        chromium.close()
