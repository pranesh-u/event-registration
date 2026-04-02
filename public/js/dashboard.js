/**
 * Dashboard Page Handler
 */

(function() {
    'use strict';

    const organizerStudentLists = {};
    const userNameEl = document.getElementById('userName');
    const userDisplayNameEl = document.getElementById('userDisplayName');
    const userRoleEl = document.getElementById('userRole');
    const userEmailEl = document.getElementById('userEmail');
    const userAvatarEl = document.getElementById('userAvatar');
    const logoutBtn = document.getElementById('logoutBtn');
    const registerEventBtn = document.getElementById('registerEventBtn');
    const viewRegistrationsBtn = document.getElementById('viewRegistrationsBtn');
    const registrationsCard = document.getElementById('registrationsCard');
    const registrationsTitleEl = document.getElementById('registrationsTitle');
    const availableEventsCard = document.getElementById('availableEventsCard');
    const availableEventsListEl = document.getElementById('availableEventsList');
    const refreshEventsBtn = document.getElementById('refreshEventsBtn');
    const organizerEventsCard = document.getElementById('organizerEventsCard');
    const organizerEventsListEl = document.getElementById('organizerEventsList');
    const refreshOrganizerEventsBtn = document.getElementById('refreshOrganizerEventsBtn');
    const registrationsListEl = document.getElementById('registrationsList');

    let currentUser = null;
    let availableEvents = [];

    function getToken() {
        return localStorage.getItem('token');
    }

    function getUser() {
        const userStr = localStorage.getItem('user');
        if (userStr) {
            try {
                return JSON.parse(userStr);
            } catch (e) {
                return null;
            }
        }
        return null;
    }

    function isOrganizer() {
        return currentUser && currentUser.role === 'organizer';
    }

    function isStudent() {
        return currentUser && currentUser.role === 'student';
    }

    function checkAuth() {
        const user = getUser();
        const token = getToken();

        if (!token || !user) {
            window.location.href = '/login';
            return null;
        }

        return user;
    }

    function displayUserInfo(user) {
        userNameEl.textContent = user.username;
        userDisplayNameEl.textContent = user.username;
        userEmailEl.textContent = user.email;
        userAvatarEl.textContent = user.username.charAt(0).toUpperCase();

        const roleDisplay = user.role.charAt(0).toUpperCase() + user.role.slice(1);
        userRoleEl.textContent = `Role: ${roleDisplay}`;

        if (isOrganizer()) {
            organizerEventsCard.style.display = 'block';
            registerEventBtn.textContent = 'Create Event';
            viewRegistrationsBtn.textContent = 'View My Events';
        }

        if (isStudent()) {
            availableEventsCard.style.display = 'block';
        }
    }

    async function loadMyRegistrations() {
        if (!isStudent()) return;

        registrationsListEl.innerHTML = '<p class="no-registrations">Loading your registrations...</p>';

        try {
            const response = await fetch('/api/my-registrations', {
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });
            const result = await response.json();

            if (result.success) {
                displayMyRegistrations(result.data || []);
            } else {
                registrationsListEl.innerHTML = '<p class="no-registrations">Unable to load your registrations.</p>';
            }
        } catch (error) {
            console.error('Error loading my registrations:', error);
            registrationsListEl.innerHTML = '<p class="no-registrations">Unable to load your registrations.</p>';
        }
    }

    async function loadAvailableEvents() {
        if (!isStudent()) return;

        availableEventsListEl.innerHTML = '<p class="no-registrations">Loading available events...</p>';

        try {
            const response = await fetch('/api/events', {
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });
            const result = await response.json();

            if (result.success) {
                availableEvents = result.data || [];
                displayAvailableEvents(availableEvents);
            } else {
                availableEventsListEl.innerHTML = '<p class="no-registrations">Unable to load events right now.</p>';
            }
        } catch (error) {
            console.error('Error loading events:', error);
            availableEventsListEl.innerHTML = '<p class="no-registrations">Unable to load events right now.</p>';
        }
    }

    async function loadOrganizerEvents() {
        if (!isOrganizer()) return;

        organizerEventsListEl.innerHTML = '<p class="no-registrations">Loading your events...</p>';

        try {
            const response = await fetch('/api/my-events', {
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });
            const result = await response.json();

            if (result.success) {
                displayOrganizerEvents(result.data || []);
            } else {
                organizerEventsListEl.innerHTML = '<p class="no-registrations">Unable to load your events.</p>';
            }
        } catch (error) {
            console.error('Error loading organizer events:', error);
            organizerEventsListEl.innerHTML = '<p class="no-registrations">Unable to load your events.</p>';
        }
    }

    function displayOrganizerEvents(events) {
        if (!events || events.length === 0) {
            organizerEventsListEl.innerHTML = '<p class="no-registrations">You have not created any events yet.</p>';
            return;
        }

        const html = events.map(event => `
            <div class="event-card">
                <div class="event-card-header">
                    <div>
                        <h4>${event.eventName}</h4>
                        <p class="section-subtitle">${event.eventTypeDisplayName}</p>
                    </div>
                    <span class="capacity-badge">${event.bookedSeats} registered</span>
                </div>
                <div class="event-meta">
                    <span><strong>Date:</strong> ${formatDate(event.date)}</span>
                    <span><strong>Time:</strong> ${event.timeSlotDisplayName}</span>
                    <span><strong>Venue:</strong> ${event.venueName}</span>
                    <span><strong>Available Seats:</strong> ${event.availableSeats}</span>
                </div>
                <div class="event-actions">
                    <button type="button" class="btn btn-secondary btn-sm organizer-students-btn" data-event-id="${event.id}">
                        View Registered Students
                    </button>
                    <button type="button" class="btn btn-danger btn-sm organizer-delete-event-btn" data-event-id="${event.id}">
                        Delete Event
                    </button>
                </div>
                <div class="organizer-students-panel" id="organizerStudents-${event.id}" style="display: none;"></div>
            </div>
        `).join('');

        organizerEventsListEl.innerHTML = `<div class="event-list">${html}</div>`;
    }

    function renderOrganizerStudents(eventId, students) {
        const panel = document.getElementById(`organizerStudents-${eventId}`);
        if (!panel) return;

        if (!students || students.length === 0) {
            panel.innerHTML = '<p class="no-registrations">No students have registered for this event yet.</p>';
            return;
        }

        panel.innerHTML = students.map(student => `
            <div class="registration-item organizer-student-item">
                <div class="item-header">
                    <span class="item-email">${student.email || 'No email'}</span>
                </div>
                <div class="item-details">
                    <span><strong>Name:</strong> ${student.fullName || '-'}</span>
                    <span><strong>Phone:</strong> ${student.phone || '-'}</span>
                    <span><strong>Seats:</strong> ${student.seats || 0}</span>
                    <span><strong>Registered On:</strong> ${formatDate(student.createdAt)}</span>
                </div>
            </div>
        `).join('');
    }

    async function toggleOrganizerStudents(eventId, button) {
        const panel = document.getElementById(`organizerStudents-${eventId}`);
        if (!panel) return;

        const isOpen = panel.style.display !== 'none';
        if (isOpen) {
            panel.style.display = 'none';
            button.textContent = 'View Registered Students';
            return;
        }

        panel.style.display = 'block';
        button.textContent = 'Hide Registered Students';

        if (organizerStudentLists[eventId]) {
            renderOrganizerStudents(eventId, organizerStudentLists[eventId]);
            return;
        }

        panel.innerHTML = '<p class="no-registrations">Loading registered students...</p>';

        try {
            const response = await fetch(`/api/my-events/${eventId}/registrations`, {
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });
            const result = await response.json();

            if (result.success) {
                organizerStudentLists[eventId] = result.data || [];
                renderOrganizerStudents(eventId, organizerStudentLists[eventId]);
            } else {
                panel.innerHTML = '<p class="no-registrations">Unable to load registered students.</p>';
            }
        } catch (error) {
            console.error('Error loading organizer student list:', error);
            panel.innerHTML = '<p class="no-registrations">Unable to load registered students.</p>';
        }
    }

    async function deleteEvent(eventId) {
        if (!confirm('Are you sure you want to delete this event and all student registrations for it?')) {
            return;
        }

        try {
            const response = await fetch(`/api/events/${eventId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });
            const result = await response.json();

            if (result.success) {
                delete organizerStudentLists[eventId];
                const deletedRecords = result.data && typeof result.data.deletedRecords === 'number'
                    ? result.data.deletedRecords
                    : 1;
                showToast(`Event deleted successfully. Removed ${deletedRecords} record${deletedRecords === 1 ? '' : 's'}.`, 'success');
                loadOrganizerEvents();
            } else {
                showToast(result.error || 'Failed to delete event', 'error');
            }
        } catch (error) {
            console.error('Error deleting event:', error);
            showToast('Failed to delete event', 'error');
        }
    }

    function displayMyRegistrations(registrations) {
        if (!registrations || registrations.length === 0) {
            registrationsListEl.innerHTML = '<p class="no-registrations">You have not registered for any events yet.</p>';
            return;
        }

        const html = registrations.map(reg => `
            <div class="registration-item">
                <div class="item-header">
                    <span class="item-id">Registration: ${reg.id}</span>
                </div>
                <div class="item-details">
                    <span><strong>Event:</strong> ${reg.eventName || reg.eventDisplayName || reg.event}</span>
                    <span><strong>Type:</strong> ${reg.eventDisplayName || reg.event}</span>
                    <span><strong>Date:</strong> ${formatDate(reg.date)}</span>
                    <span><strong>Time:</strong> ${reg.timeSlotDisplayName || reg.timeSlot}</span>
                    <span><strong>Venue:</strong> ${reg.venueName || reg.venue || '-'}</span>
                    <span><strong>Seats:</strong> ${reg.seats || 0}</span>
                </div>
            </div>
        `).join('');

        registrationsListEl.innerHTML = html;
    }

    function displayAvailableEvents(events) {
        if (!events || events.length === 0) {
            availableEventsListEl.innerHTML = '<p class="no-registrations">No events are currently open for registration.</p>';
            return;
        }

        const html = events.map(event => `
            <div class="event-card ${event.isFull ? 'is-full' : ''}" data-event-id="${event.id}">
                <div class="event-card-header">
                    <div>
                        <h4>${event.eventName}</h4>
                        <p class="section-subtitle">${event.eventTypeDisplayName}</p>
                    </div>
                    <span class="capacity-badge ${event.isFull ? 'is-full' : ''}">
                        ${event.isFull ? 'Maximum capacity reached' : `${event.availableSeats} seat${event.availableSeats === 1 ? '' : 's'} left`}
                    </span>
                </div>
                <div class="event-meta">
                    <span><strong>Date:</strong> ${formatDate(event.date)}</span>
                    <span><strong>Time:</strong> ${event.timeSlotDisplayName}</span>
                    <span><strong>Venue:</strong> ${event.venueName}</span>
                    <span><strong>Booked:</strong> ${event.bookedSeats} / ${event.capacity}</span>
                </div>
                <form class="event-register-form" data-event-id="${event.id}">
                    <div class="form-group">
                        <label for="seats-${event.id}">Seats</label>
                        <input
                            id="seats-${event.id}"
                            class="form-control"
                            type="number"
                            min="1"
                            max="${Math.max(event.availableSeats, 1)}"
                            value="1"
                            ${event.isFull ? 'disabled' : ''}
                        >
                    </div>
                    <button type="submit" class="btn btn-primary" ${event.isFull ? 'disabled' : ''}>
                        ${event.isFull ? 'Full' : 'Register'}
                    </button>
                </form>
                <div class="event-alert ${event.isFull ? 'error' : ''}" data-event-alert="${event.id}">
                    ${event.isFull ? 'This event is at max capacity. Please pick another event.' : ''}
                </div>
            </div>
        `).join('');

        availableEventsListEl.innerHTML = `<div class="event-list">${html}</div>`;
    }

    function updateEventAlert(eventId, message, type = 'error') {
        const alertEl = document.querySelector(`[data-event-alert="${eventId}"]`);
        if (!alertEl) return;

        alertEl.textContent = message;
        alertEl.classList.remove('success', 'error');
        if (message) {
            alertEl.classList.add(type);
        }
    }

    async function registerForStudentEvent(eventId, seatCount, submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Registering...';

        try {
            const response = await fetch('/api/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getToken()}`
                },
                body: JSON.stringify({ eventId, seats: seatCount })
            });
            const result = await response.json();

            if (response.ok && result.success) {
                showToast('Event registration successful', 'success');
                registrationsCard.style.display = 'block';
                await Promise.all([loadAvailableEvents(), loadMyRegistrations()]);
                return;
            }

            const message = (result.errors && (result.errors.seats || result.errors.event || result.errors.venue))
                || result.error
                || 'Registration failed. Please try again.';
            showToast(message, 'error');
            updateEventAlert(eventId, message, 'error');
        } catch (error) {
            console.error('Error registering for event:', error);
            showToast('Unable to register for the event right now.', 'error');
            updateEventAlert(eventId, 'Unable to register for the event right now.', 'error');
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'Register';
        }
    }

    async function handleStudentRegistration(event) {
        const form = event.target.closest('.event-register-form');
        if (!form) return;

        event.preventDefault();

        const eventId = form.dataset.eventId;
        const seatInput = form.querySelector('.form-control');
        const submitButton = form.querySelector('button[type="submit"]');
        const selectedEvent = availableEvents.find(item => item.id === eventId);
        const seatCount = parseInt(seatInput.value, 10);

        if (!selectedEvent || selectedEvent.availableSeats <= 0) {
            const message = 'This event is at max capacity. Please pick another event.';
            showToast(message, 'error');
            updateEventAlert(eventId, message, 'error');
            return;
        }

        if (Number.isNaN(seatCount) || seatCount < 1) {
            const message = 'Please choose at least 1 seat.';
            showToast(message, 'error');
            updateEventAlert(eventId, message, 'error');
            return;
        }

        if (seatCount > selectedEvent.availableSeats) {
            const message = `Only ${selectedEvent.availableSeats} seat${selectedEvent.availableSeats === 1 ? '' : 's'} are available for this event.`;
            showToast(message, 'error');
            updateEventAlert(eventId, message, 'error');
            return;
        }

        updateEventAlert(eventId, '', 'success');
        await registerForStudentEvent(eventId, seatCount, submitButton);
    }

    async function deleteRegistration(id) {
        if (!confirm('Are you sure you want to delete this registration?')) {
            return;
        }

        try {
            const response = await fetch(`/api/registrations/${id}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });

            const result = await response.json();

            if (result.success) {
                showToast('Registration deleted successfully', 'success');
                loadOrganizerEvents();
                loadAvailableEvents();
            } else {
                showToast(result.error || 'Failed to delete registration', 'error');
            }
        } catch (error) {
            console.error('Error deleting:', error);
            showToast('Failed to delete registration', 'error');
        }
    }

    function formatDate(dateStr) {
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        return new Date(dateStr).toLocaleDateString('en-US', options);
    }

    function showToast(message, type = 'success') {
        const existingToast = document.querySelector('.toast');
        if (existingToast) {
            existingToast.remove();
        }

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('show');
        }, 10);

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 4000);
    }

    function logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
    }

    function toggleRegistrations() {
        if (isOrganizer()) {
            organizerEventsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
            loadOrganizerEvents();
            return;
        }

        const shouldShow = registrationsCard.style.display === 'none';
        registrationsCard.style.display = shouldShow ? 'block' : 'none';

        if (shouldShow && isStudent()) {
            loadMyRegistrations();
        }
    }

    function init() {
        currentUser = checkAuth();

        if (!currentUser) {
            return;
        }

        displayUserInfo(currentUser);

        if (isOrganizer()) {
            loadOrganizerEvents();
        }

        if (isStudent()) {
            loadAvailableEvents();
        }

        logoutBtn.addEventListener('click', logout);

        registerEventBtn.addEventListener('click', () => {
            if (isOrganizer()) {
                window.location.href = '/book';
                return;
            }

            availableEventsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        viewRegistrationsBtn.addEventListener('click', toggleRegistrations);
        refreshEventsBtn.addEventListener('click', loadAvailableEvents);
        refreshOrganizerEventsBtn.addEventListener('click', loadOrganizerEvents);
        availableEventsListEl.addEventListener('submit', handleStudentRegistration);
        organizerEventsListEl.addEventListener('click', event => {
            const button = event.target.closest('.organizer-students-btn');
            if (button) {
                toggleOrganizerStudents(button.dataset.eventId, button);
                return;
            }

            const deleteButton = event.target.closest('.organizer-delete-event-btn');
            if (deleteButton) {
                deleteEvent(deleteButton.dataset.eventId);
            }
        });

        window.deleteRegistration = deleteRegistration;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
