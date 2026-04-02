const express = require('express');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'event-registration-secret-key-2024';
const DATA_DIR = path.join(__dirname, 'data');

// Data files
const REGISTRATIONS_FILE = path.join(DATA_DIR, 'registrations.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Venue data with capacities
const VENUES = {
    'main-hall': { name: 'Main Hall', capacity: 100 },
    'conference-room-a': { name: 'Conference Room A', capacity: 30 },
    'conference-room-b': { name: 'Conference Room B', capacity: 30 },
    'workshop-space': { name: 'Workshop Space', capacity: 20 },
    'auditorium': { name: 'Auditorium', capacity: 200 }
};

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// Helper: Read users from JSON file
function readUsers() {
    try {
        if (!fs.existsSync(USERS_FILE)) {
            return [];
        }
        const data = fs.readFileSync(USERS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Error reading users:', err);
        return [];
    }
}

// Helper: Write users to JSON file
function writeUsers(users) {
    try {
        fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
        return true;
    } catch (err) {
        console.error('Error writing users:', err);
        return false;
    }
}

// Helper: Read registrations from JSON file
function readRegistrations() {
    try {
        if (!fs.existsSync(REGISTRATIONS_FILE)) {
            return [];
        }
        const data = fs.readFileSync(REGISTRATIONS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Error reading registrations:', err);
        return [];
    }
}

// Helper: Write registrations to JSON file
function writeRegistrations(registrations) {
    try {
        fs.writeFileSync(REGISTRATIONS_FILE, JSON.stringify(registrations, null, 2));
        return true;
    } catch (err) {
        console.error('Error writing registrations:', err);
        return false;
    }
}

function isOrganizerEvent(registration) {
    return !!registration && !!registration.eventName && !registration.fullName;
}

function getStudentEventRegistrations(registrations, eventRegistration) {
    return registrations.filter(reg => {
        if (isOrganizerEvent(reg)) {
            return false;
        }

        if (reg.parentEventId) {
            return reg.parentEventId === eventRegistration.id;
        }

        return reg.event === eventRegistration.event &&
            reg.date === eventRegistration.date &&
            reg.timeSlot === eventRegistration.timeSlot &&
            reg.venue === eventRegistration.venue;
    });
}

function buildEventFromRegistration(registration, registrations) {
    const venue = VENUES[registration.venue];
    const studentRegistrations = getStudentEventRegistrations(registrations, registration);
    const bookedSeats = studentRegistrations.reduce((sum, reg) => sum + (reg.seats || 0), 0);
    const capacity = venue ? venue.capacity : 0;
    const availableSeats = Math.max(capacity - bookedSeats, 0);

    return {
        id: registration.id,
        eventName: registration.eventName,
        eventType: registration.event,
        eventTypeDisplayName: getEventDisplayName(registration.event),
        date: registration.date,
        timeSlot: registration.timeSlot,
        timeSlotDisplayName: getTimeSlotDisplayName(registration.timeSlot),
        venue: registration.venue,
        venueName: venue ? venue.name : registration.venue,
        capacity,
        bookedSeats,
        availableSeats,
        isFull: availableSeats <= 0,
        organizerId: registration.bookedBy,
        createdAt: registration.createdAt
    };
}

function getAvailableEvents(registrations = readRegistrations()) {
    return registrations
        .filter(isOrganizerEvent)
        .map(registration => buildEventFromRegistration(registration, registrations))
        .sort((a, b) => new Date(a.date) - new Date(b.date));
}

function findOrganizerVenueConflict(registrations, venue, date, timeSlot) {
    return registrations.find(reg =>
        isOrganizerEvent(reg) &&
        reg.venue === venue &&
        reg.date === date &&
        reg.timeSlot === timeSlot
    );
}

// Helper: Check venue availability for a given date and time slot
function checkVenueAvailability(venueKey, date, timeSlot, excludeRegistrationId = null) {
    const registrations = readRegistrations();
    const venue = VENUES[venueKey];
    if (!venue) return { available: false, error: 'Invalid venue' };

    const bookedSeats = registrations
        .filter(reg => {
            if (excludeRegistrationId && reg.id === excludeRegistrationId) return false;
            return reg.venue === venueKey && reg.date === date && reg.timeSlot === timeSlot;
        })
        .reduce((sum, reg) => sum + reg.seats, 0);

    const availableSeats = venue.capacity - bookedSeats;
    return {
        available: availableSeats > 0,
        capacity: venue.capacity,
        bookedSeats,
        availableSeats
    };
}

// Middleware: Authenticate JWT token
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ success: false, error: 'Access token required' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ success: false, error: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
}

// Middleware: Check user role
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ success: false, error: 'Insufficient permissions' });
        }
        next();
    };
}

// ========================================
// Auth API Routes
// ========================================

// API: POST /api/auth/register - Register a new user
app.post('/api/auth/register', (req, res) => {
    const { username, email, password, role } = req.body;

    const errors = {};

    if (!username || username.trim().length < 3) {
        errors.username = 'Username must be at least 3 characters';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
        errors.email = 'Valid email is required';
    }

    if (!password || password.length < 6) {
        errors.password = 'Password must be at least 6 characters';
    }

    // Role validation - only allow 'student' for public registration
    // Admin can create organizer accounts
    const validRoles = ['student', 'organizer', 'admin'];
    if (!role || !validRoles.includes(role)) {
        errors.role = 'Invalid role specified';
    }

    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ success: false, errors });
    }

    const users = readUsers();

    // Check for duplicate email or username
    if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
        return res.status(400).json({
            success: false,
            errors: { email: 'Email already registered' }
        });
    }

    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
        return res.status(400).json({
            success: false,
            errors: { username: 'Username already taken' }
        });
    }

    // Create user (password stored as plain text for simplicity - use bcrypt in production)
    const newUser = {
        id: uuidv4(),
        username: username.trim(),
        email: email.toLowerCase().trim(),
        password: password, // In production, hash this!
        role: role,
        createdAt: new Date().toISOString()
    };

    users.push(newUser);

    if (!writeUsers(users)) {
        return res.status(500).json({
            success: false,
            errors: { server: 'Failed to create user' }
        });
    }

    // Generate token
    const token = jwt.sign(
        { id: newUser.id, username: newUser.username, email: newUser.email, role: newUser.role },
        JWT_SECRET,
        { expiresIn: '24h' }
    );

    res.status(201).json({
        success: true,
        message: 'Registration successful',
        data: {
            id: newUser.id,
            username: newUser.username,
            email: newUser.email,
            role: newUser.role,
            token
        }
    });
});

// API: POST /api/auth/login - Login user
app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            success: false,
            error: 'Email and password are required'
        });
    }

    const users = readUsers();
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());

    if (!user || user.password !== password) {
        return res.status(401).json({
            success: false,
            error: 'Invalid email or password'
        });
    }

    // Generate token
    const token = jwt.sign(
        { id: user.id, username: user.username, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '24h' }
    );

    res.json({
        success: true,
        message: 'Login successful',
        data: {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
            token
        }
    });
});

// API: GET /api/auth/me - Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
    res.json({
        success: true,
        data: {
            id: req.user.id,
            username: req.user.username,
            email: req.user.email,
            role: req.user.role
        }
    });
});

// ========================================
// Venues API
// ========================================

// API: GET /api/venues - Return all venues
app.get('/api/venues', (req, res) => {
    const venuesList = Object.entries(VENUES).map(([key, value]) => ({
        key,
        name: value.name,
        capacity: value.capacity
    }));
    res.json({ success: true, data: venuesList });
});

// API: GET /api/venues/availability - Check venue availability
app.get('/api/venues/availability', (req, res) => {
    const { venue, date, timeSlot } = req.query;

    if (!venue || !date || !timeSlot) {
        return res.status(400).json({
            success: false,
            error: 'venue, date, and timeSlot query parameters are required'
        });
    }

    const availability = checkVenueAvailability(venue, date, timeSlot);
    res.json({ success: true, data: availability });
});

app.get('/api/events', authenticateToken, (req, res) => {
    const registrations = readRegistrations();
    const events = getAvailableEvents(registrations);
    res.json({ success: true, data: events, count: events.length });
});

// ========================================
// Registration API (Student)
// ========================================

// API: POST /register - Save new registration (supports both Student and Organizer bookings)
app.post('/api/register', authenticateToken, (req, res) => {
    // Support both formats:
    // - Organizer booking: eventName, eventType, eventDate, timeSlot, venue
    // - Student booking: fullName, email, phone, event, date, timeSlot, seats, venue
    const {
        eventId, eventName, eventType, eventDate,
        fullName, email, phone, event, date,
        timeSlot, seats, venue
    } = req.body;

    // Determine booking type and normalize fields
    const isOrganizerBooking = !!eventName;
    const actualEventName = isOrganizerBooking ? eventName : (fullName || req.user.username);
    let actualEventType = isOrganizerBooking ? eventType : event;
    let actualEventDate = isOrganizerBooking ? eventDate : date;
    let actualTimeSlot = timeSlot;
    let actualVenue = venue;
    let actualDisplayEventName = isOrganizerBooking ? actualEventName : null;
    let selectedEvent = null;

    const errors = {};

    if (!isOrganizerBooking) {
        if (!eventId) {
            errors.event = 'Please select an available event';
        } else {
            const registrations = readRegistrations();
            const organizerRegistration = registrations.find(reg => reg.id === eventId && isOrganizerEvent(reg));

            if (!organizerRegistration) {
                errors.event = 'Selected event is no longer available';
            } else {
                selectedEvent = buildEventFromRegistration(organizerRegistration, registrations);
                actualDisplayEventName = organizerRegistration.eventName;
                actualEventType = organizerRegistration.event;
                actualEventDate = organizerRegistration.date;
                actualTimeSlot = organizerRegistration.timeSlot;
                actualVenue = organizerRegistration.venue;
            }
        }
    }

    // Validate event name
    if (!actualEventName || actualEventName.trim().length < 2) {
        errors.eventName = 'Event name is required (minimum 2 characters)';
    }

    // Validate event type
    const validEvents = ['tech-talk', 'workshop', 'seminar'];
    if (!actualEventType || !validEvents.includes(actualEventType)) {
        errors.eventType = 'Please select a valid event type';
    }

    // Validate venue
    if (!actualVenue || !VENUES[actualVenue]) {
        errors.venue = 'Please select a valid venue';
    }

    // Validate date
    if (!actualEventDate) {
        errors.eventDate = 'Please select a date';
    } else {
        const selectedDate = new Date(actualEventDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (selectedDate <= today) {
            errors.eventDate = 'Please select a future date';
        }
    }

    // Validate time slot
    const validTimeSlots = ['morning', 'afternoon', 'evening'];
    if (!actualTimeSlot || !validTimeSlots.includes(actualTimeSlot)) {
        errors.timeSlot = 'Please select a time slot';
    }

    // For organizer bookings, seats is not required
    let seatCount = 0;
    if (!isOrganizerBooking) {
        // Student booking - validate seats
        if (seats !== undefined && seats !== null && seats !== '') {
            seatCount = parseInt(seats, 10);
            if (isNaN(seatCount) || seatCount < 1 || seatCount > 5) {
                errors.seats = 'Number of seats must be between 1 and 5';
            }
        } else {
            errors.seats = 'Please select how many seats you want to book';
        }
    }

    // Check venue availability
    if (actualVenue && actualEventDate && actualTimeSlot && !errors.venue && !errors.eventDate && !errors.timeSlot) {
        const registrations = readRegistrations();

        if (isOrganizerBooking) {
            const conflictingEvent = findOrganizerVenueConflict(registrations, actualVenue, actualEventDate, actualTimeSlot);
            if (conflictingEvent) {
                errors.venue = 'An event is already scheduled for this venue on the selected date and time slot';
            }
        }

        const availability = checkVenueAvailability(actualVenue, actualEventDate, actualTimeSlot);
        if (!errors.venue && !availability.available) {
            errors.venue = 'The selected venue is fully booked for this date and time slot';
        } else if (!errors.venue && !isOrganizerBooking && selectedEvent && selectedEvent.isFull) {
            errors.seats = 'This event has reached maximum capacity';
        } else if (!errors.venue && !isOrganizerBooking && selectedEvent && seatCount > selectedEvent.availableSeats) {
            errors.seats = `Only ${selectedEvent.availableSeats} seats available for this event`;
        } else if (!errors.venue && !isOrganizerBooking && seatCount > availability.availableSeats) {
            errors.seats = `Only ${availability.availableSeats} seats available for this venue/date/time slot`;
        }
    }

    if (!isOrganizerBooking) {
        const registrations = readRegistrations();
        const duplicateRegistration = registrations.find(reg =>
            !isOrganizerEvent(reg) &&
            reg.bookedBy === req.user.id &&
            reg.parentEventId === eventId
        );

        if (duplicateRegistration) {
            errors.event = 'You have already registered for this event';
        }
    }

    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ success: false, errors });
    }

    // Create registration record
    const newRegistration = {
        id: uuidv4(),
        eventName: isOrganizerBooking ? actualEventName.trim() : actualDisplayEventName,
        fullName: !isOrganizerBooking ? actualEventName.trim() : null,
        email: email ? email.trim().toLowerCase() : (req.user ? req.user.email : null),
        phone: phone ? phone.trim() : null,
        event: actualEventType,
        date: actualEventDate,
        timeSlot: actualTimeSlot,
        seats: seatCount > 0 ? seatCount : null,
        venue: actualVenue,
        parentEventId: !isOrganizerBooking ? eventId : null,
        bookedBy: req.user ? req.user.id : null,
        bookedByRole: req.user ? req.user.role : null,
        createdAt: new Date().toISOString()
    };

    const registrations = readRegistrations();
    registrations.push(newRegistration);

    if (!writeRegistrations(registrations)) {
        return res.status(500).json({
            success: false,
            errors: { server: 'Failed to save registration. Please try again.' }
        });
    }

    res.status(201).json({
        success: true,
        message: isOrganizerBooking ? 'Venue booked successfully!' : 'Registration successful!',
        data: {
            id: newRegistration.id,
            eventName: newRegistration.eventName,
            eventType: getEventDisplayName(actualEventType),
            event: newRegistration.event,
            eventDisplayName: getEventDisplayName(actualEventType),
            date: newRegistration.date,
            timeSlot: getTimeSlotDisplayName(actualTimeSlot),
            seats: newRegistration.seats,
            venue: newRegistration.venue,
            venueName: VENUES[newRegistration.venue].name,
            parentEventId: newRegistration.parentEventId,
            createdAt: newRegistration.createdAt
        }
    });
});

// ========================================
// Admin/Organizer API Routes
// ========================================

// API: GET /api/registrations - Return all registrations (Admin/Organizer)
app.get('/api/registrations', authenticateToken, (req, res) => {
    const registrations = readRegistrations();
    const formattedRegistrations = registrations.map(reg => ({
        id: reg.id,
        eventName: reg.eventName,
        fullName: reg.fullName,
        email: reg.email,
        phone: reg.phone,
        eventType: getEventDisplayName(reg.event),
        event: reg.event,
        eventDisplayName: getEventDisplayName(reg.event),
        date: reg.date,
        timeSlot: reg.timeSlot,
        timeSlotDisplayName: getTimeSlotDisplayName(reg.timeSlot),
        seats: reg.seats,
        venue: reg.venue,
        venueName: VENUES[reg.venue] ? VENUES[reg.venue].name : reg.venue,
        parentEventId: reg.parentEventId || null,
        bookedByRole: reg.bookedByRole || null,
        createdAt: reg.createdAt
    }));

    res.json({ success: true, data: formattedRegistrations });
});

app.get('/api/my-registrations', authenticateToken, (req, res) => {
    const registrations = readRegistrations();
    const myRegistrations = registrations
        .filter(reg => !isOrganizerEvent(reg) && reg.bookedBy === req.user.id)
        .map(reg => ({
            id: reg.id,
            fullName: reg.fullName,
            email: reg.email,
            phone: reg.phone,
            eventName: reg.eventName,
            eventType: getEventDisplayName(reg.event),
            event: reg.event,
            eventDisplayName: getEventDisplayName(reg.event),
            date: reg.date,
            timeSlot: reg.timeSlot,
            timeSlotDisplayName: getTimeSlotDisplayName(reg.timeSlot),
            seats: reg.seats,
            venue: reg.venue,
            venueName: VENUES[reg.venue] ? VENUES[reg.venue].name : reg.venue,
            parentEventId: reg.parentEventId || null,
            createdAt: reg.createdAt
        }));

    res.json({ success: true, data: myRegistrations, count: myRegistrations.length });
});

app.get('/api/my-events', authenticateToken, (req, res) => {
    const registrations = readRegistrations();
    const myEvents = registrations
        .filter(reg => isOrganizerEvent(reg) && reg.bookedBy === req.user.id)
        .map(reg => buildEventFromRegistration(reg, registrations));

    res.json({ success: true, data: myEvents, count: myEvents.length });
});

app.get('/api/my-events/:eventId/registrations', authenticateToken, (req, res) => {
    const { eventId } = req.params;
    const registrations = readRegistrations();
    const eventRegistration = registrations.find(reg =>
        isOrganizerEvent(reg) &&
        reg.id === eventId &&
        reg.bookedBy === req.user.id
    );

    if (!eventRegistration) {
        return res.status(404).json({ success: false, error: 'Event not found for this organizer' });
    }

    const studentRegistrations = getStudentEventRegistrations(registrations, eventRegistration).map(reg => ({
        id: reg.id,
        fullName: reg.fullName,
        email: reg.email,
        phone: reg.phone,
        seats: reg.seats,
        createdAt: reg.createdAt
    }));

    res.json({ success: true, data: studentRegistrations, count: studentRegistrations.length });
});

app.delete('/api/events/:eventId', authenticateToken, (req, res) => {
    const { eventId } = req.params;
    const registrations = readRegistrations();
    const eventRegistration = registrations.find(reg => isOrganizerEvent(reg) && reg.id === eventId);

    if (!eventRegistration) {
        return res.status(404).json({ success: false, error: 'Event not found' });
    }

    const canDelete = req.user.role === 'admin' || eventRegistration.bookedBy === req.user.id;
    if (!canDelete) {
        return res.status(403).json({ success: false, error: 'You do not have permission to delete this event' });
    }

    const filteredRegistrations = registrations.filter(reg => {
        if (reg.id === eventId) {
            return false;
        }

        if (reg.parentEventId) {
            return reg.parentEventId !== eventId;
        }

        if (isOrganizerEvent(reg)) {
            return true;
        }

        return !(reg.event === eventRegistration.event &&
            reg.date === eventRegistration.date &&
            reg.timeSlot === eventRegistration.timeSlot &&
            reg.venue === eventRegistration.venue);
    });

    const deletedCount = registrations.length - filteredRegistrations.length;

    if (!writeRegistrations(filteredRegistrations)) {
        return res.status(500).json({ success: false, error: 'Failed to delete event' });
    }

    res.json({
        success: true,
        message: 'Event deleted successfully',
        data: {
            id: eventRegistration.id,
            eventName: eventRegistration.eventName,
            deletedRecords: deletedCount
        }
    });
});

// API: GET /api/registrations/search - Search registrations
app.get('/api/registrations/search', authenticateToken, (req, res) => {
    const { email } = req.query;

    if (!email) {
        return res.status(400).json({
            success: false,
            error: 'Email query parameter is required'
        });
    }

    const registrations = readRegistrations();
    const found = registrations
        .filter(reg => reg.email && reg.email.toLowerCase().includes(email.toLowerCase()))
        .map(reg => ({
            id: reg.id,
            eventName: reg.eventName,
            fullName: reg.fullName,
            email: reg.email,
            phone: reg.phone,
            eventType: getEventDisplayName(reg.event),
            event: reg.event,
            eventDisplayName: getEventDisplayName(reg.event),
            date: reg.date,
            timeSlot: reg.timeSlot,
            timeSlotDisplayName: getTimeSlotDisplayName(reg.timeSlot),
            seats: reg.seats,
            venue: reg.venue,
            venueName: VENUES[reg.venue] ? VENUES[reg.venue].name : reg.venue,
            parentEventId: reg.parentEventId || null,
            bookedByRole: reg.bookedByRole || null,
            createdAt: reg.createdAt
        }));

    res.json({ success: true, data: found, count: found.length });
});

// API: DELETE /api/registrations/:id - Delete registration
app.delete('/api/registrations/:id', authenticateToken, (req, res) => {
    const { id } = req.params;

    const registrations = readRegistrations();
    const index = registrations.findIndex(reg => reg.id === id);

    if (index === -1) {
        return res.status(404).json({ success: false, error: 'Registration not found' });
    }

    const deleted = registrations.splice(index, 1)[0];

    if (!writeRegistrations(registrations)) {
        return res.status(500).json({ success: false, error: 'Failed to delete registration' });
    }

    res.json({
        success: true,
        message: 'Registration deleted successfully',
        data: { id: deleted.id, fullName: deleted.fullName, email: deleted.email }
    });
});

// ========================================
// User Management (Admin only)
// ========================================

// API: GET /api/users - Get all users (Admin only)
app.get('/api/users', authenticateToken, requireRole('admin'), (req, res) => {
    const users = readUsers();
    const safeUsers = users.map(u => ({
        id: u.id,
        username: u.username,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt
    }));
    res.json({ success: true, data: safeUsers });
});

// API: POST /api/users - Create user (Admin only)
app.post('/api/users', authenticateToken, requireRole('admin'), (req, res) => {
    const { username, email, password, role } = req.body;

    const errors = {};

    if (!username || username.trim().length < 3) {
        errors.username = 'Username must be at least 3 characters';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
        errors.email = 'Valid email is required';
    }

    if (!password || password.length < 6) {
        errors.password = 'Password must be at least 6 characters';
    }

    const validRoles = ['student', 'organizer', 'admin'];
    if (!role || !validRoles.includes(role)) {
        errors.role = 'Invalid role';
    }

    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ success: false, errors });
    }

    const users = readUsers();

    if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
        return res.status(400).json({ success: false, errors: { email: 'Email already registered' } });
    }

    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
        return res.status(400).json({ success: false, errors: { username: 'Username already taken' } });
    }

    const newUser = {
        id: uuidv4(),
        username: username.trim(),
        email: email.toLowerCase().trim(),
        password: password,
        role: role,
        createdAt: new Date().toISOString()
    };

    users.push(newUser);

    if (!writeUsers(users)) {
        return res.status(500).json({ success: false, errors: { server: 'Failed to create user' } });
    }

    res.status(201).json({
        success: true,
        message: 'User created successfully',
        data: {
            id: newUser.id,
            username: newUser.username,
            email: newUser.email,
            role: newUser.role
        }
    });
});

// API: DELETE /api/users/:id - Delete user (Admin only)
app.delete('/api/users/:id', authenticateToken, requireRole('admin'), (req, res) => {
    const { id } = req.params;

    // Prevent admin from deleting themselves
    if (id === req.user.id) {
        return res.status(400).json({ success: false, error: 'Cannot delete your own account' });
    }

    const users = readUsers();
    const index = users.findIndex(u => u.id === id);

    if (index === -1) {
        return res.status(404).json({ success: false, error: 'User not found' });
    }

    const deleted = users.splice(index, 1)[0];

    if (!writeUsers(users)) {
        return res.status(500).json({ success: false, error: 'Failed to delete user' });
    }

    res.json({
        success: true,
        message: 'User deleted successfully',
        data: { id: deleted.id, username: deleted.username, email: deleted.email }
    });
});

// API: GET /api/stats - Get registration stats (Admin/Organizer)
app.get('/api/stats', authenticateToken, (req, res) => {
    const registrations = readRegistrations();

    const stats = {
        totalRegistrations: registrations.length,
        byEvent: {},
        byVenue: {},
        byDate: {},
        totalSeats: registrations.reduce((sum, r) => sum + r.seats, 0)
    };

    registrations.forEach(reg => {
        stats.byEvent[reg.event] = (stats.byEvent[reg.event] || 0) + 1;
        stats.byVenue[reg.venue] = (stats.byVenue[reg.venue] || 0) + reg.seats;
        stats.byDate[reg.date] = (stats.byDate[reg.date] || 0) + reg.seats;
    });

    res.json({ success: true, data: stats });
});

// ========================================
// Helper Functions
// ========================================

function getEventDisplayName(event) {
    const eventNames = {
        'tech-talk': 'Tech Talk',
        'workshop': 'Workshop',
        'seminar': 'Seminar'
    };
    return eventNames[event] || event;
}

function getTimeSlotDisplayName(timeSlot) {
    const timeSlotNames = {
        'morning': 'Morning',
        'afternoon': 'Afternoon',
        'evening': 'Evening'
    };
    return timeSlotNames[timeSlot] || timeSlot;
}

// ========================================
// Static Pages
// ========================================

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/book', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

app.get('/success', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'success.html'));
});

app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ========================================
// Initialize Default Admin
// ========================================

function initDefaultAdmin() {
    const users = readUsers();
    if (!users.some(u => u.role === 'admin')) {
        const defaultAdmin = {
            id: uuidv4(),
            username: 'admin',
            email: 'admin@event.com',
            password: 'admin123',
            role: 'admin',
            createdAt: new Date().toISOString()
        };
        users.push(defaultAdmin);
        writeUsers(users);
        console.log('Default admin created: admin@event.com / admin123');
    }
}

initDefaultAdmin();

// ========================================
// Start Server
// ========================================

app.listen(PORT, () => {
    console.log(`Event Registration App running at http://localhost:${PORT}`);
    console.log(`Default admin login: admin@event.com / admin123`);
    console.log(`API Endpoints:`);
    console.log(`  Auth:`);
    console.log(`    POST   /api/auth/register`);
    console.log(`    POST   /api/auth/login`);
    console.log(`    GET    /api/auth/me`);
    console.log(`  Venues:`);
    console.log(`    GET    /api/venues`);
    console.log(`    GET    /api/venues/availability`);
    console.log(`  Registration:`);
    console.log(`    POST   /api/register`);
    console.log(`  Admin/Organizer:`);
    console.log(`    GET    /api/registrations`);
    console.log(`    GET    /api/registrations/search?email=xxx`);
    console.log(`    DELETE /api/registrations/:id`);
    console.log(`  Admin Only:`);
    console.log(`    GET    /api/users`);
    console.log(`    POST   /api/users`);
    console.log(`    DELETE /api/users/:id`);
    console.log(`    GET    /api/stats`);
});
