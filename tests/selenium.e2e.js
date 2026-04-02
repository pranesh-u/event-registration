const fs = require('fs');
const path = require('path');
const { Builder, By, Key, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const http = require('http');
const { spawn } = require('child_process');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const TEST_TIMEOUT_MS = 25000;
const SCREENSHOT_DIR = path.join(__dirname, 'screenshots');

function logStep(message) {
    const now = new Date().toISOString();
    console.log(`[${now}] ${message}`);
}

function makeFutureDate(daysFromNow = 30) {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    return date.toISOString().split('T')[0];
}

function httpGetStatus(url) {
    return new Promise((resolve) => {
        const req = http.get(url, (res) => {
            resolve(res.statusCode || 0);
            res.resume();
        });

        req.on('error', () => resolve(0));
        req.setTimeout(2000, () => {
            req.destroy();
            resolve(0);
        });
    });
}

async function isServerRunning() {
    const status = await httpGetStatus(`${BASE_URL}/login`);
    return status > 0;
}

async function waitForServer(maxAttempts = 40) {
    for (let i = 0; i < maxAttempts; i += 1) {
        if (await isServerRunning()) {
            return true;
        }
        await sleep(500);
    }
    return false;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function killProcessTree(pid) {
    return new Promise((resolve) => {
        if (!pid) {
            resolve();
            return;
        }

        const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
            stdio: 'ignore'
        });

        killer.on('exit', () => resolve());
        killer.on('error', () => resolve());
    });
}

async function startServerIfNeeded() {
    if (await isServerRunning()) {
        logStep('Server already running. Reusing existing process.');
        return null;
    }

    logStep('Starting server process (node server.js)...');
    const serverProcess = spawn('node', ['server.js'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false
    });

    serverProcess.stdout.on('data', (chunk) => {
        process.stdout.write(`[server] ${chunk}`);
    });

    serverProcess.stderr.on('data', (chunk) => {
        process.stderr.write(`[server-error] ${chunk}`);
    });

    const up = await waitForServer();
    if (!up) {
        throw new Error('Server did not start in time.');
    }

    logStep('Server is ready.');
    return serverProcess;
}

async function stopServer(serverProcess) {
    if (!serverProcess || serverProcess.killed) {
        return;
    }

    logStep('Stopping server process...');
    serverProcess.kill();
    await killProcessTree(serverProcess.pid);
}

async function buildDriver() {
    const options = new chrome.Options();

    if (String(process.env.HEADLESS || '').toLowerCase() === 'true') {
        options.addArguments('--headless=new');
        logStep('HEADLESS=true detected, running browser in headless mode.');
    } else {
        logStep('Running browser in visible mode (not headless).');
    }

    // Use a larger viewport so captured screenshots include more page content.
    options.addArguments('--window-size=1800,1400');

    return new Builder()
        .forBrowser('chrome')
        .setChromeOptions(options)
        .build();
}

function assertCondition(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

function ensureScreenshotDir() {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

function sanitizeFilePart(value) {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
}

async function takeScreenshot(driver, label) {
    ensureScreenshotDir();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `${timestamp}-${sanitizeFilePart(label)}.png`;
    const filePath = path.join(SCREENSHOT_DIR, fileName);
    const image = await driver.takeScreenshot();
    fs.writeFileSync(filePath, image, 'base64');
    logStep(`Saved screenshot: ${filePath}`);
    return filePath;
}

async function waitForPath(driver, expectedPath) {
    await driver.wait(async () => {
        const currentUrl = await driver.getCurrentUrl();
        return new URL(currentUrl).pathname === expectedPath;
    }, TEST_TIMEOUT_MS, `Timed out waiting for path ${expectedPath}`);
}

async function openAndResetStorage(driver, path = '/login') {
    await driver.get(`${BASE_URL}${path}`);
    await driver.manage().window().setRect({ width: 1800, height: 1400 });
    await driver.executeScript('window.localStorage.clear(); window.sessionStorage.clear();');
    await driver.navigate().refresh();
}

async function typeById(driver, id, value) {
    const el = await driver.wait(until.elementLocated(By.id(id)), TEST_TIMEOUT_MS);
    await driver.wait(until.elementIsVisible(el), TEST_TIMEOUT_MS);
    await el.clear();
    await el.sendKeys(value);
}

async function selectByIdValue(driver, id, value) {
    const el = await driver.wait(until.elementLocated(By.id(id)), TEST_TIMEOUT_MS);
    await driver.wait(until.elementIsVisible(el), TEST_TIMEOUT_MS);

    const tagName = (await el.getTagName()).toLowerCase();
    if (tagName === 'select') {
        const normalized = String(value || '').trim().toLowerCase();
        const options = await el.findElements(By.css('option'));

        for (const option of options) {
            const optionValue = (await option.getAttribute('value') || '').trim().toLowerCase();
            const optionText = (await option.getText() || '').trim().toLowerCase();

            if (optionValue === normalized || optionText === normalized) {
                await option.click();
                return;
            }
        }

        throw new Error(`Unable to find select option for ${id}: ${value}`);
    }

    await el.clear();
    await el.sendKeys(value);
}

async function waitForSelectOption(driver, id, optionValueOrText) {
    const normalized = String(optionValueOrText || '').trim().toLowerCase();
    const selectEl = await driver.wait(until.elementLocated(By.id(id)), TEST_TIMEOUT_MS);

    await driver.wait(async () => {
        const options = await selectEl.findElements(By.css('option'));
        for (const option of options) {
            const optionValue = (await option.getAttribute('value') || '').trim().toLowerCase();
            const optionText = (await option.getText() || '').trim().toLowerCase();
            if (optionValue === normalized || optionText === normalized) {
                return true;
            }
        }
        return false;
    }, TEST_TIMEOUT_MS, `Timed out waiting for ${id} option: ${optionValueOrText}`);
}

async function selectRoleInRegisterForm(driver, roleInput) {
    const roleSelect = await driver.wait(until.elementLocated(By.id('role')), TEST_TIMEOUT_MS);
    await driver.wait(until.elementIsVisible(roleSelect), TEST_TIMEOUT_MS);

    const normalized = String(roleInput || '').trim().toLowerCase();
    const roleValue = normalized === 'event organizer' ? 'organizer' : normalized;

    const options = await roleSelect.findElements(By.css('option'));
    for (const option of options) {
        const optionValue = (await option.getAttribute('value') || '').trim().toLowerCase();
        const optionText = (await option.getText() || '').trim().toLowerCase();

        if (
            optionValue === roleValue ||
            optionText === roleValue ||
            (roleValue === 'organizer' && optionText.includes('event organizer'))
        ) {
            await option.click();
            return;
        }
    }

    throw new Error(`Unable to find role option for: ${roleInput}`);
}

async function clickById(driver, id) {
    const el = await driver.wait(until.elementLocated(By.id(id)), TEST_TIMEOUT_MS);
    await driver.wait(until.elementIsVisible(el), TEST_TIMEOUT_MS);
    await el.click();
}

async function registerUserFromUi(driver, user) {
    logStep(`Registering ${user.role} account: ${user.email}`);
    await driver.get(`${BASE_URL}/register`);
    await takeScreenshot(driver, `${user.role}-register-page`);

    await typeById(driver, 'username', user.username);
    await typeById(driver, 'email', user.email);
    await typeById(driver, 'password', user.password);
    await selectRoleInRegisterForm(driver, user.role);

    await clickById(driver, 'submitBtn');
    await waitForPath(driver, '/dashboard');

    const roleText = await driver.findElement(By.id('userRole')).getText();
    assertCondition(
        roleText.toLowerCase().includes(user.role),
        `Expected role text to include ${user.role}, got: ${roleText}`
    );
    await takeScreenshot(driver, `${user.role}-dashboard-after-register`);
}

async function logoutFromDashboard(driver) {
    const logout = await driver.wait(until.elementLocated(By.id('logoutBtn')), TEST_TIMEOUT_MS);
    await logout.click();
    await waitForPath(driver, '/login');
}

async function loginFromUi(driver, user) {
    logStep(`Logging in as ${user.role}: ${user.email}`);
    await driver.get(`${BASE_URL}/login`);

    await typeById(driver, 'email', user.email);
    await typeById(driver, 'password', user.password);
    await clickById(driver, 'submitBtn');

    if (user.role === 'admin') {
        await waitForPath(driver, '/admin');
    } else {
        await waitForPath(driver, '/dashboard');
    }
}

async function invalidLoginIsRejected(driver) {
    logStep('Testing invalid login rejection');
    await driver.get(`${BASE_URL}/login`);
    await takeScreenshot(driver, 'invalid-login-page');

    await typeById(driver, 'email', `invalid_${Date.now()}@mail.test`);
    await typeById(driver, 'password', 'wrong-password');
    await clickById(driver, 'submitBtn');

    await driver.wait(async () => {
        const bodyText = await driver.findElement(By.tagName('body')).getText();
        return bodyText.toLowerCase().includes('invalid email or password');
    }, TEST_TIMEOUT_MS, 'Expected invalid login message was not shown.');
    await takeScreenshot(driver, 'invalid-login-error');
}

async function organizerCreatesEvent(driver, eventData) {
    logStep(`Organizer creating event: ${eventData.eventName}`);

    await clickById(driver, 'registerEventBtn');
    await waitForPath(driver, '/book');
    await takeScreenshot(driver, 'organizer-event-form');

    await typeById(driver, 'eventName', eventData.eventName);
    await selectByIdValue(driver, 'eventType', eventData.eventType);
    await typeById(driver, 'eventDate', eventData.eventDate);
    await selectByIdValue(driver, 'timeSlot', eventData.timeSlot);
    await waitForSelectOption(driver, 'venue', eventData.venue);
    await selectByIdValue(driver, 'venue', eventData.venue);

    await clickById(driver, 'submitBtn');
    await waitForPath(driver, '/success');

    const successEventName = await driver.findElement(By.id('eventName')).getText();
    assertCondition(
        successEventName.includes(eventData.eventName),
        `Expected success page event name to include ${eventData.eventName}, got: ${successEventName}`
    );
    await takeScreenshot(driver, 'organizer-event-success');

    await clickById(driver, 'dashboardBtn');
    await waitForPath(driver, '/dashboard');
    await takeScreenshot(driver, 'organizer-dashboard-after-event-create');
}

async function organizerCannotCreateEventForBlockedVenueSlot(driver, eventData) {
    logStep(`Organizer attempting blocked slot booking: ${eventData.eventName}`);

    await clickById(driver, 'registerEventBtn');
    await waitForPath(driver, '/book');

    await typeById(driver, 'eventName', eventData.eventName);
    await selectByIdValue(driver, 'eventType', eventData.eventType);
    await typeById(driver, 'eventDate', eventData.eventDate);
    await selectByIdValue(driver, 'timeSlot', eventData.timeSlot);
    await waitForSelectOption(driver, 'venue', eventData.venue);
    await selectByIdValue(driver, 'venue', eventData.venue);

    await clickById(driver, 'submitBtn');

    await waitForPath(driver, '/book');

    const venueErrorEl = await driver.wait(until.elementLocated(By.id('venueError')), TEST_TIMEOUT_MS);
    await driver.wait(async () => {
        const text = await venueErrorEl.getText();
        return text.toLowerCase().includes('already scheduled');
    }, TEST_TIMEOUT_MS, 'Expected venue conflict error for blocked slot was not shown.');

    const venueErrorText = await venueErrorEl.getText();
    assertCondition(
        venueErrorText.toLowerCase().includes('already scheduled'),
        `Expected blocked venue error, got: ${venueErrorText}`
    );
    await takeScreenshot(driver, 'organizer-venue-conflict-error');

    await clickById(driver, 'dashboardBtn');
    await waitForPath(driver, '/dashboard');
}

async function studentRegistersForEvent(driver, eventName) {
    logStep(`Student registering for event: ${eventName}`);

    await driver.wait(until.elementLocated(By.id('availableEventsList')), TEST_TIMEOUT_MS);
    await takeScreenshot(driver, 'student-dashboard-available-events');

    await driver.wait(async () => {
        const text = await driver.findElement(By.id('availableEventsList')).getText();
        return text.includes(eventName);
    }, TEST_TIMEOUT_MS, `Timed out waiting for event to appear: ${eventName}`);

    const eventCards = await driver.findElements(By.css('#availableEventsList .event-card'));
    let targetCard = null;

    for (const card of eventCards) {
        const text = await card.getText();
        if (text.includes(eventName)) {
            targetCard = card;
            break;
        }
    }

    assertCondition(targetCard, `Could not find event card for ${eventName}`);

    const seatInput = await targetCard.findElement(By.css('input[type="number"]'));
    await seatInput.sendKeys(Key.chord(Key.CONTROL, 'a'), '1');

    const submitButton = await targetCard.findElement(By.css('button[type="submit"]'));
    await submitButton.click();

    await driver.wait(
        async () => {
            const pageText = await driver.findElement(By.tagName('body')).getText();
            return pageText.toLowerCase().includes('event registration successful');
        },
        TEST_TIMEOUT_MS,
        'Timed out waiting for successful student registration toast.'
    );

    const registrationsCard = await driver.findElement(By.id('registrationsCard'));
    const isHidden = await registrationsCard.getCssValue('display');
    if (isHidden === 'none') {
        await clickById(driver, 'viewRegistrationsBtn');
    }

    await driver.wait(async () => {
        const display = await registrationsCard.getCssValue('display');
        return display !== 'none';
    }, TEST_TIMEOUT_MS, 'Timed out waiting for registrations panel to become visible.');

    const registrationsListEl = await driver.wait(until.elementLocated(By.id('registrationsList')), TEST_TIMEOUT_MS);
    await driver.wait(async () => {
        const text = await registrationsListEl.getText();
        return text.includes(eventName);
    }, TEST_TIMEOUT_MS, `Timed out waiting for registration list to include ${eventName}`);
    await takeScreenshot(driver, 'student-registration-success');
}

async function studentDuplicateRegistrationIsBlocked(driver, eventName) {
    logStep(`Student attempting duplicate registration for event: ${eventName}`);

    const cards = await driver.findElements(By.css('#availableEventsList .event-card'));

    let targetCard = null;
    for (const card of cards) {
        const text = await card.getText();
        if (text.includes(eventName)) {
            targetCard = card;
            break;
        }
    }

    assertCondition(targetCard, `Could not find event card for duplicate registration check: ${eventName}`);

    const seatInput = await targetCard.findElement(By.css('input[type="number"]'));
    await seatInput.sendKeys(Key.chord(Key.CONTROL, 'a'), '1');
    await targetCard.findElement(By.css('button[type="submit"]')).click();

    await driver.wait(async () => {
        const bodyText = await driver.findElement(By.tagName('body')).getText();
        return bodyText.toLowerCase().includes('already registered for this event');
    }, TEST_TIMEOUT_MS, 'Expected duplicate registration error was not shown.');

    const bodyText = await driver.findElement(By.tagName('body')).getText();
    assertCondition(
        bodyText.toLowerCase().includes('already registered for this event'),
        'Duplicate registration was not rejected as expected.'
    );
    await takeScreenshot(driver, 'student-duplicate-registration-error');
}

async function organizerCanViewRegisteredStudents(driver, eventName, studentEmail) {
    logStep(`Organizer verifying registered students for event: ${eventName}`);

    await clickById(driver, 'viewRegistrationsBtn');

    await driver.wait(until.elementLocated(By.css('#organizerEventsList .event-card')), TEST_TIMEOUT_MS);

    const eventCards = await driver.findElements(By.css('#organizerEventsList .event-card'));
    let targetCard = null;

    for (const card of eventCards) {
        const text = await card.getText();
        if (text.includes(eventName)) {
            targetCard = card;
            break;
        }
    }

    assertCondition(targetCard, `Could not find organizer event card for ${eventName}`);

    const studentsButton = await targetCard.findElement(By.css('.organizer-students-btn'));
    await studentsButton.click();

    const panel = await targetCard.findElement(By.css('.organizer-students-panel'));
    await driver.wait(async () => {
        const text = await panel.getText();
        return text.toLowerCase().includes(studentEmail.toLowerCase());
    }, TEST_TIMEOUT_MS, 'Expected registered student email was not shown to organizer.');

    const panelText = await panel.getText();
    assertCondition(
        panelText.toLowerCase().includes(studentEmail.toLowerCase()),
        `Expected organizer student list to include ${studentEmail}, got: ${panelText}`
    );
    await takeScreenshot(driver, 'organizer-view-registered-students');
}

async function runCase(name, fn) {
    logStep(`START TEST: ${name}`);
    const started = Date.now();

    try {
        await fn();
        const elapsed = Date.now() - started;
        logStep(`PASS TEST: ${name} (${elapsed}ms)`);
    } catch (error) {
        const elapsed = Date.now() - started;
        logStep(`FAIL TEST: ${name} (${elapsed}ms)`);
        throw error;
    }
}

async function run() {
    ensureScreenshotDir();
    const stamp = Date.now();
    const venues = ['main-hall', 'conference-room-a', 'conference-room-b', 'workshop-space', 'auditorium'];
    const timeSlots = ['morning', 'afternoon', 'evening'];
    const venue = venues[stamp % venues.length];
    const timeSlot = timeSlots[stamp % timeSlots.length];
    const eventDate = makeFutureDate(30 + (stamp % 20));

    const organizer = {
        username: `org_${stamp}`,
        email: `org_${stamp}@mail.test`,
        password: 'Pass1234!',
        role: 'organizer'
    };

    const student = {
        username: `std_${stamp}`,
        email: `std_${stamp}@mail.test`,
        password: 'Pass1234!',
        role: 'student'
    };

    const eventData = {
        eventName: `Selenium Event ${stamp}`,
        eventType: 'workshop',
        eventDate,
        timeSlot,
        venue
    };

    const blockedVenueAttempt = {
        eventName: `Blocked Venue Attempt ${stamp}`,
        eventType: 'seminar',
        eventDate: eventData.eventDate,
        timeSlot: eventData.timeSlot,
        venue: eventData.venue
    };

    const serverProcess = await startServerIfNeeded();
    const driver = await buildDriver();

    try {
        await runCase('Organizer registration creates username and account', async () => {
            await openAndResetStorage(driver, '/register');
            await registerUserFromUi(driver, organizer);
        });

        await runCase('Organizer login works', async () => {
            await logoutFromDashboard(driver);
            await loginFromUi(driver, organizer);
        });

        await runCase('Organizer creates a new event', async () => {
            await organizerCreatesEvent(driver, eventData);
        });

        await runCase('Organizer cannot create event when venue slot is already blocked', async () => {
            await organizerCannotCreateEventForBlockedVenueSlot(driver, blockedVenueAttempt);
        });

        await runCase('Invalid login is rejected', async () => {
            await logoutFromDashboard(driver);
            await invalidLoginIsRejected(driver);
        });

        await runCase('Student registration creates username and account', async () => {
            await driver.executeScript('window.localStorage.clear(); window.sessionStorage.clear();');
            await registerUserFromUi(driver, student);
        });

        await runCase('Student login works', async () => {
            await logoutFromDashboard(driver);
            await loginFromUi(driver, student);
        });

        await runCase('Student registers for organizer event', async () => {
            await studentRegistersForEvent(driver, eventData.eventName);
        });

        await runCase('Duplicate student registration is blocked', async () => {
            await studentDuplicateRegistrationIsBlocked(driver, eventData.eventName);
        });

        await runCase('Organizer can view registered students', async () => {
            await logoutFromDashboard(driver);
            await loginFromUi(driver, organizer);
            await organizerCanViewRegisteredStudents(driver, eventData.eventName, student.email);
        });

        logStep('All Selenium test cases completed successfully.');
    } finally {
        await driver.quit();
        await stopServer(serverProcess);
    }
}

run().catch((error) => {
    console.error('E2E test run failed:');
    console.error(error.stack || error.message || error);
    process.exit(1);
});
