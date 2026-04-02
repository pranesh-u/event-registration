const { chromium } = require('playwright');
const http = require('http');
const { spawn } = require('child_process');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const TEST_TIMEOUT_MS = 25000;

function logStep(message) {
    const now = new Date().toISOString();
    console.log(`[${now}] ${message}`);
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        if (await isServerRunning()) {
            return true;
        }
        await sleep(500);
    }
    return false;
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

    const ready = await waitForServer();
    if (!ready) {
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

function assertCondition(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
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

async function waitForUrl(page, expectedPath) {
    await page.waitForURL((url) => new URL(url).pathname === expectedPath, { timeout: TEST_TIMEOUT_MS });
}

async function ensureLoginPage(page) {
    const pathname = new URL(page.url()).pathname;
    if (pathname !== '/login') {
        if (await page.locator('#logoutBtn').count()) {
            await page.locator('#logoutBtn').click();
            await waitForUrl(page, '/login');
            return;
        }

        await page.goto(`${BASE_URL}/login`);
    }
}

async function waitForSelectOption(page, selector, optionValueOrText) {
    const normalized = String(optionValueOrText || '').trim().toLowerCase();

    await page.waitForFunction(
        ({ selector: selectSelector, normalizedValue }) => {
            const selectEl = document.querySelector(selectSelector);
            if (!selectEl) return false;
            return Array.from(selectEl.options || []).some((option) => {
                const value = String(option.value || '').trim().toLowerCase();
                const text = String(option.textContent || '').trim().toLowerCase();
                return value === normalizedValue || text === normalizedValue;
            });
        },
        { selector, normalizedValue: normalized },
        { timeout: TEST_TIMEOUT_MS }
    );
}

async function registerUser(page, user) {
    logStep(`Registering ${user.role} account: ${user.email}`);
    await page.goto(`${BASE_URL}/register`);
    await page.locator('#username').fill(user.username);
    await page.locator('#email').fill(user.email);
    await page.locator('#password').fill(user.password);
    await page.locator('#role').selectOption({ value: user.role });
    await page.locator('#submitBtn').click();
    await waitForUrl(page, '/dashboard');

    const roleText = await page.locator('#userRole').textContent();
    assertCondition(
        String(roleText || '').toLowerCase().includes(user.role),
        `Expected role text to include ${user.role}, got: ${roleText}`
    );
}

async function login(page, user) {
    logStep(`Logging in as ${user.role}: ${user.email}`);
    await page.goto(`${BASE_URL}/login`);
    await page.locator('#email').fill(user.email);
    await page.locator('#password').fill(user.password);
    await page.locator('#submitBtn').click();
    await waitForUrl(page, user.role === 'admin' ? '/admin' : '/dashboard');
}

async function invalidLoginIsRejected(page) {
    logStep('Testing invalid login rejection');

    await page.evaluate(() => {
        window.localStorage.clear();
        window.sessionStorage.clear();
    });

    await page.goto(`${BASE_URL}/login`);
    await page.locator('#email').fill(`invalid_${Date.now()}@mail.test`);
    await page.locator('#password').fill('wrong-password');
    await page.locator('#submitBtn').click();

    await page.waitForFunction(
        () => document.body.textContent.toLowerCase().includes('invalid email or password'),
        { timeout: TEST_TIMEOUT_MS }
    );
}

async function organizerCreatesEvent(page, eventData) {
    logStep(`Organizer creating event: ${eventData.eventName}`);
    await page.locator('#registerEventBtn').click();
    await waitForUrl(page, '/book');

    await page.locator('#eventName').fill(eventData.eventName);
    await page.locator('#eventType').selectOption(eventData.eventType);
    await page.locator('#eventDate').fill(eventData.eventDate);
    await page.locator('#timeSlot').selectOption(eventData.timeSlot);
    await waitForSelectOption(page, '#venue', eventData.venue);
    await page.locator('#venue').selectOption(eventData.venue);

    await page.locator('#submitBtn').click();
    await waitForUrl(page, '/success');

    const successEventName = await page.locator('#eventName').textContent();
    assertCondition(
        String(successEventName || '').includes(eventData.eventName),
        `Expected success page event name to include ${eventData.eventName}, got: ${successEventName}`
    );

    await page.locator('#dashboardBtn').click();
    await waitForUrl(page, '/dashboard');
}

async function organizerBlockedSlot(page, eventData) {
    logStep(`Organizer attempting blocked slot booking: ${eventData.eventName}`);
    await page.locator('#registerEventBtn').click();
    await waitForUrl(page, '/book');

    await page.locator('#eventName').fill(eventData.eventName);
    await page.locator('#eventType').selectOption(eventData.eventType);
    await page.locator('#eventDate').fill(eventData.eventDate);
    await page.locator('#timeSlot').selectOption(eventData.timeSlot);
    await waitForSelectOption(page, '#venue', eventData.venue);
    await page.locator('#venue').selectOption(eventData.venue);

    await page.locator('#submitBtn').click();
    await waitForUrl(page, '/book');

    await page.locator('#venueError').waitFor({ state: 'visible', timeout: TEST_TIMEOUT_MS });
    const venueErrorText = await page.locator('#venueError').textContent();
    assertCondition(
        String(venueErrorText || '').toLowerCase().includes('already scheduled'),
        `Expected blocked venue error, got: ${venueErrorText}`
    );

    await page.locator('#dashboardBtn').click();
    await waitForUrl(page, '/dashboard');
}

async function studentRegistersForEvent(page, eventName) {
    logStep(`Student registering for event: ${eventName}`);
    await page.locator('#availableEventsCard').waitFor({ state: 'visible', timeout: TEST_TIMEOUT_MS });

    const eventCard = page.locator('#availableEventsList .event-card', { hasText: eventName }).first();
    await eventCard.waitFor({ state: 'visible', timeout: TEST_TIMEOUT_MS });

    const seatInput = eventCard.locator('input[type="number"]');
    await seatInput.fill('1');
    await eventCard.locator('button[type="submit"]').click();

    await page.waitForFunction(
        () => document.body.textContent.toLowerCase().includes('event registration successful'),
        { timeout: TEST_TIMEOUT_MS }
    );

    const registrationsCard = page.locator('#registrationsCard');
    const display = await registrationsCard.evaluate((el) => getComputedStyle(el).display);
    if (display === 'none') {
        await page.locator('#viewRegistrationsBtn').click();
    }

    await registrationsCard.waitFor({ state: 'visible', timeout: TEST_TIMEOUT_MS });
    await page.waitForFunction(
        (expectedText) => document.querySelector('#registrationsList')?.textContent.includes(expectedText),
        eventName,
        { timeout: TEST_TIMEOUT_MS }
    );
}

async function studentDuplicateRegistrationIsBlocked(page, eventName) {
    logStep(`Student attempting duplicate registration for event: ${eventName}`);

    const eventCard = page.locator('#availableEventsList .event-card', { hasText: eventName }).first();
    await eventCard.waitFor({ state: 'visible', timeout: TEST_TIMEOUT_MS });

    await eventCard.locator('input[type="number"]').fill('1');
    await eventCard.locator('button[type="submit"]').click();

    await page.waitForFunction(
        () => document.body.textContent.toLowerCase().includes('already registered for this event'),
        { timeout: TEST_TIMEOUT_MS }
    );
}

async function organizerCanViewRegisteredStudents(page, eventName, studentEmail) {
    logStep(`Organizer verifying registered students for event: ${eventName}`);

    await page.locator('#viewRegistrationsBtn').click();
    await page.locator('#organizerEventsList .event-card').first().waitFor({ state: 'visible', timeout: TEST_TIMEOUT_MS });

    const eventCard = page.locator('#organizerEventsList .event-card', { hasText: eventName }).first();
    await eventCard.waitFor({ state: 'visible', timeout: TEST_TIMEOUT_MS });

    await eventCard.locator('.organizer-students-btn').click();
    const panel = eventCard.locator('.organizer-students-panel');

    await page.waitForFunction(
        (expectedEmail) => document.body.textContent.toLowerCase().includes(expectedEmail.toLowerCase()),
        studentEmail,
        { timeout: TEST_TIMEOUT_MS }
    );

    const panelText = await panel.textContent();
    assertCondition(
        String(panelText || '').toLowerCase().includes(studentEmail.toLowerCase()),
        `Expected organizer student list to include ${studentEmail}, got: ${panelText}`
    );
}

async function run() {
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
        eventName: `Playwright Event ${stamp}`,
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
    const browser = await chromium.launch({
        headless: String(process.env.HEADLESS || '').toLowerCase() === 'true',
        slowMo: String(process.env.SLOWMO || '').trim() ? Number(process.env.SLOWMO) : 0
    });

    const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultTimeout(TEST_TIMEOUT_MS);

    try {
        await runCase('Organizer registration creates username and account', async () => {
            await registerUser(page, organizer);
        });

        await runCase('Organizer login works', async () => {
            await page.locator('#logoutBtn').click();
            await waitForUrl(page, '/login');
            await login(page, organizer);
        });

        await runCase('Organizer creates a new event', async () => {
            await organizerCreatesEvent(page, eventData);
        });

        await runCase('Organizer cannot create event when venue slot is already blocked', async () => {
            await organizerBlockedSlot(page, blockedVenueAttempt);
        });

        await runCase('Invalid login is rejected', async () => {
            await invalidLoginIsRejected(page);
        });

        await runCase('Student registration creates username and account', async () => {
            await ensureLoginPage(page);
            await page.evaluate(() => {
                window.localStorage.clear();
                window.sessionStorage.clear();
            });
            await registerUser(page, student);
        });

        await runCase('Student login works', async () => {
            await page.locator('#logoutBtn').click();
            await waitForUrl(page, '/login');
            await login(page, student);
        });

        await runCase('Student registers for organizer event', async () => {
            await studentRegistersForEvent(page, eventData.eventName);
        });

        await runCase('Duplicate student registration is blocked', async () => {
            await studentDuplicateRegistrationIsBlocked(page, eventData.eventName);
        });

        await runCase('Organizer can view registered students', async () => {
            await page.locator('#logoutBtn').click();
            await waitForUrl(page, '/login');
            await login(page, organizer);
            await organizerCanViewRegisteredStudents(page, eventData.eventName, student.email);
        });

        logStep('All Playwright test cases completed successfully.');
    } finally {
        await browser.close();
        await stopServer(serverProcess);
    }
}

run().catch((error) => {
    console.error('Playwright E2E test run failed:');
    console.error(error.stack || error.message || error);
    process.exit(1);
});
