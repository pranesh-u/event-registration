/**
 * Admin Page Handler
 */

(function() {
    'use strict';

    const adminNameEl = document.getElementById('adminName');
    const logoutBtn = document.getElementById('logoutBtn');
    const createUserForm = document.getElementById('createUserForm');
    const usersListEl = document.getElementById('usersList');
    const registrationsListEl = document.getElementById('registrationsList');
    const venuesListEl = document.getElementById('venuesList');
    const searchEmailInput = document.getElementById('searchEmail');
    const searchBtn = document.getElementById('searchBtn');
    const searchErrorEl = document.getElementById('searchError');
    const searchResultsEl = document.getElementById('searchResults');

    // Form elements
    const newUsernameInput = document.getElementById('newUsername');
    const newEmailInput = document.getElementById('newEmail');
    const newPasswordInput = document.getElementById('newPassword');
    const newRoleSelect = document.getElementById('newRole');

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

    function checkAuth() {
        const user = getUser();
        const token = getToken();

        if (!token || !user) {
            window.location.href = '/login';
            return null;
        }

        if (user.role !== 'admin') {
            window.location.href = '/dashboard';
            return null;
        }

        return user;
    }

    function displayUserInfo(user) {
        adminNameEl.textContent = user.username;
    }

    async function loadVenues() {
        try {
            const response = await fetch('/api/venues');
            const result = await response.json();

            if (result.success) {
                displayVenues(result.data);
            }
        } catch (error) {
            console.error('Error loading venues:', error);
        }
    }

    function displayVenues(venues) {
        const html = venues.map(venue => `
            <div class="venue-card">
                <h5>${venue.name}</h5>
                <p>Capacity: ${venue.capacity}</p>
            </div>
        `).join('');

        venuesListEl.innerHTML = html;
    }

    async function loadUsers() {
        try {
            const response = await fetch('/api/users', {
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });

            const result = await response.json();

            if (result.success) {
                displayUsers(result.data);
            }
        } catch (error) {
            console.error('Error loading users:', error);
        }
    }

    function displayUsers(users) {
        if (!users || users.length === 0) {
            usersListEl.innerHTML = '<p class="no-registrations">No users found</p>';
            return;
        }

        const html = users.map(user => `
            <div class="user-item" data-id="${user.id}">
                <div class="user-info">
                    <span class="user-name">${user.username}</span>
                    <span class="user-email">${user.email}</span>
                    <span class="user-role role-${user.role}">${user.role}</span>
                </div>
                <div class="user-actions">
                    ${user.role !== 'admin' ? `
                        <button type="button" class="btn btn-danger btn-sm"
                                onclick="window.deleteUser('${user.id}')">
                            Delete
                        </button>
                    ` : '<span class="admin-badge">Admin</span>'}
                </div>
            </div>
        `).join('');

        usersListEl.innerHTML = html;
    }

    async function loadAllRegistrations() {
        try {
            const response = await fetch('/api/registrations', {
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });

            const result = await response.json();

            if (result.success) {
                displayRegistrations(result.data);
            }
        } catch (error) {
            console.error('Error loading registrations:', error);
        }
    }

    function isEventDefinition(registration) {
        return !!registration.eventName && !registration.fullName;
    }

    function belongsToEvent(studentRegistration, eventRegistration) {
        if (studentRegistration.parentEventId) {
            return studentRegistration.parentEventId === eventRegistration.id;
        }

        return studentRegistration.event === eventRegistration.event &&
            studentRegistration.date === eventRegistration.date &&
            studentRegistration.timeSlot === eventRegistration.timeSlot &&
            studentRegistration.venue === eventRegistration.venue;
    }

    function displayRegistrations(registrations) {
        if (!registrations || registrations.length === 0) {
            registrationsListEl.innerHTML = '<p class="no-registrations">No registrations yet</p>';
            return;
        }

        const eventRegistrations = registrations.filter(isEventDefinition);
        if (eventRegistrations.length === 0) {
            registrationsListEl.innerHTML = '<p class="no-registrations">No events have been created yet.</p>';
            return;
        }

        const html = eventRegistrations.map(eventReg => {
            const studentRegistrations = registrations.filter(reg =>
                !isEventDefinition(reg) && belongsToEvent(reg, eventReg)
            );

            const studentsHtml = studentRegistrations.length ? studentRegistrations.map(studentReg => `
                <div class="registration-item student-registration-item" data-id="${studentReg.id}">
                    <div class="item-header">
                        <span class="item-id">ID: ${studentReg.id}</span>
                        <span class="item-email">${studentReg.email || 'No email'}</span>
                        <button type="button" class="btn btn-danger delete-btn"
                                data-id="${studentReg.id}"
                                onclick="window.deleteRegistration('${studentReg.id}')">
                            Delete
                        </button>
                    </div>
                    <div class="item-details">
                        <span><strong>Name:</strong> ${studentReg.fullName || '-'}</span>
                        <span><strong>Phone:</strong> ${studentReg.phone || '-'}</span>
                        <span><strong>Seats:</strong> ${studentReg.seats || 0}</span>
                        <span><strong>Registered On:</strong> ${formatDate(studentReg.createdAt || studentReg.date)}</span>
                    </div>
                </div>
            `).join('') : '<p class="no-registrations">No students registered for this event yet.</p>';

            return `
                <div class="event-group-card">
                    <div class="event-group-header">
                        <div>
                            <h5>${eventReg.eventName}</h5>
                            <p>${eventReg.eventDisplayName || eventReg.event}</p>
                        </div>
                        <div class="event-group-actions">
                            <span class="event-group-count">${studentRegistrations.length} student${studentRegistrations.length === 1 ? '' : 's'}</span>
                            <button type="button" class="btn btn-danger btn-sm"
                                    onclick="window.deleteEvent('${eventReg.id}')">
                                Delete Event
                            </button>
                        </div>
                    </div>
                    <div class="item-details event-group-meta">
                        <span><strong>Event Date:</strong> ${formatDate(eventReg.date)}</span>
                        <span><strong>Time:</strong> ${eventReg.timeSlotDisplayName || eventReg.timeSlot}</span>
                        <span><strong>Venue:</strong> ${eventReg.venueName || eventReg.venue || '-'}</span>
                    </div>
                    <div class="event-group-students-heading">
                        <strong>Registered Students</strong>
                    </div>
                    <div class="student-registrations-list">
                        ${studentsHtml}
                    </div>
                </div>
            `;
        }).join('');

        registrationsListEl.innerHTML = html;
    }

    async function searchByEmail() {
        const email = searchEmailInput.value.trim();

        if (!email) {
            searchErrorEl.textContent = 'Please enter an email to search';
            searchResultsEl.innerHTML = '';
            return;
        }

        searchErrorEl.textContent = '';

        try {
            const response = await fetch(`/api/registrations/search?email=${encodeURIComponent(email)}`, {
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });

            const result = await response.json();

            if (result.success) {
                displaySearchResults(result.data);
            } else {
                searchErrorEl.textContent = result.error || 'Search failed';
            }
        } catch (error) {
            console.error('Error searching:', error);
            searchErrorEl.textContent = 'Search failed. Please try again.';
        }
    }

    function displaySearchResults(results) {
        if (!results || results.length === 0) {
            searchResultsEl.innerHTML = '<p class="no-registrations">No registrations found for this email</p>';
            return;
        }

        const html = results.map(reg => `
            <div class="search-result-item">
                <div class="detail-row">
                    <span class="detail-label">Registration ID:</span>
                    <span class="detail-value">${reg.id}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Full Name:</span>
                    <span class="detail-value">${reg.fullName}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Event:</span>
                    <span class="detail-value">${reg.eventDisplayName || reg.event}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Date:</span>
                    <span class="detail-value">${formatDate(reg.date)}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Time Slot:</span>
                    <span class="detail-value">${reg.timeSlotDisplayName || reg.timeSlot}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Venue:</span>
                    <span class="detail-value">${reg.venueName || reg.venue || '-'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Seats:</span>
                    <span class="detail-value">${reg.seats}</span>
                </div>
            </div>
        `).join('');

        searchResultsEl.innerHTML = html;
    }

    async function createUser(formData) {
        try {
            const response = await fetch('/api/users', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getToken()}`
                },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (result.success) {
                showToast('User created successfully', 'success');
                createUserForm.reset();
                loadUsers();
            } else {
                if (result.errors) {
                    handleCreateUserErrors(result.errors);
                } else {
                    showToast(result.error || 'Failed to create user', 'error');
                }
            }
        } catch (error) {
            console.error('Error creating user:', error);
            showToast('Failed to create user', 'error');
        }
    }

    function handleCreateUserErrors(errors) {
        if (errors.username) {
            document.getElementById('newUsernameError').textContent = errors.username;
        }
        if (errors.email) {
            document.getElementById('newEmailError').textContent = errors.email;
        }
        if (errors.password) {
            document.getElementById('newPasswordError').textContent = errors.password;
        }
        if (errors.role) {
            document.getElementById('newRoleError').textContent = errors.role;
        }
    }

    function clearCreateUserErrors() {
        document.getElementById('newUsernameError').textContent = '';
        document.getElementById('newEmailError').textContent = '';
        document.getElementById('newPasswordError').textContent = '';
        document.getElementById('newRoleError').textContent = '';
    }

    async function deleteUser(id) {
        if (!confirm('Are you sure you want to delete this user?')) {
            return;
        }

        try {
            const response = await fetch(`/api/users/${id}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });

            const result = await response.json();

            if (result.success) {
                showToast('User deleted successfully', 'success');
                loadUsers();
            } else {
                showToast(result.error || 'Failed to delete user', 'error');
            }
        } catch (error) {
            console.error('Error deleting user:', error);
            showToast('Failed to delete user', 'error');
        }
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
                loadAllRegistrations();
            } else {
                showToast(result.error || 'Failed to delete registration', 'error');
            }
        } catch (error) {
            console.error('Error deleting registration:', error);
            showToast('Failed to delete registration', 'error');
        }
    }

    async function deleteEvent(id) {
        if (!confirm('Are you sure you want to delete this event and all student registrations for it?')) {
            return;
        }

        try {
            const response = await fetch(`/api/events/${id}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${getToken()}`
                }
            });

            const result = await response.json();

            if (result.success) {
                const deletedRecords = result.data && typeof result.data.deletedRecords === 'number'
                    ? result.data.deletedRecords
                    : 1;
                showToast(`Event deleted successfully. Removed ${deletedRecords} record${deletedRecords === 1 ? '' : 's'}.`, 'success');
                loadAllRegistrations();
            } else {
                showToast(result.error || 'Failed to delete event', 'error');
            }
        } catch (error) {
            console.error('Error deleting event:', error);
            showToast('Failed to delete event', 'error');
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

    function init() {
        const user = checkAuth();

        if (!user) {
            return;
        }

        displayUserInfo(user);

        loadUsers();
        loadAllRegistrations();
        loadVenues();

        // Event listeners
        logoutBtn.addEventListener('click', logout);

        createUserForm.addEventListener('submit', (e) => {
            e.preventDefault();
            clearCreateUserErrors();

            const formData = {
                username: newUsernameInput.value.trim(),
                email: newEmailInput.value.trim(),
                password: newPasswordInput.value,
                role: newRoleSelect.value
            };

            // Basic validation
            let hasErrors = false;

            if (!formData.username || formData.username.length < 3) {
                document.getElementById('newUsernameError').textContent = 'Username must be at least 3 characters';
                hasErrors = true;
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!formData.email || !emailRegex.test(formData.email)) {
                document.getElementById('newEmailError').textContent = 'Valid email is required';
                hasErrors = true;
            }

            if (!formData.password || formData.password.length < 6) {
                document.getElementById('newPasswordError').textContent = 'Password must be at least 6 characters';
                hasErrors = true;
            }

            if (!formData.role) {
                document.getElementById('newRoleError').textContent = 'Please select a role';
                hasErrors = true;
            }

            if (!hasErrors) {
                createUser(formData);
            }
        });

        searchBtn.addEventListener('click', searchByEmail);

        searchEmailInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                searchByEmail();
            }
        });

        searchEmailInput.addEventListener('input', () => {
            if (!searchEmailInput.value.trim()) {
                searchResultsEl.innerHTML = '';
                searchErrorEl.textContent = '';
            }
        });

        // Expose functions globally
        window.deleteUser = deleteUser;
        window.deleteRegistration = deleteRegistration;
        window.deleteEvent = deleteEvent;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
