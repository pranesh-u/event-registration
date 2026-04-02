/**
 * Success Page Handler
 * Displays registration confirmation and admin panel
 */

(function() {
    'use strict';

    // DOM Elements
    const eventNameEl = document.getElementById('eventName');
    const eventTypeEl = document.getElementById('eventType');
    const dateEl = document.getElementById('date');
    const timeSlotEl = document.getElementById('timeSlot');
    const venueEl = document.getElementById('venue');
    const registerAnotherBtn = document.getElementById('registerAnotherBtn');
    const dashboardBtn = document.getElementById('dashboardBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const adminSection = document.getElementById('adminSection');
    const searchEmailInput = document.getElementById('searchEmail');
    const searchBtn = document.getElementById('searchBtn');
    const searchErrorEl = document.getElementById('searchError');
    const searchResultsEl = document.getElementById('searchResults');
    const registrationsListEl = document.getElementById('registrationsList');

    // ========================================
    // Display Registration Data
    // ========================================

    function displayRegistrationData() {
        const dataStr = sessionStorage.getItem('registrationData');

        if (!dataStr) {
            window.location.href = '/login';
            return;
        }

        try {
            const data = JSON.parse(dataStr);

            // Format date for display
            const formattedDate = formatDate(data.date);

            // Populate confirmation details - only event fields
            eventNameEl.textContent = data.eventName || data.fullName || '-';
            eventTypeEl.textContent = data.eventDisplayName || data.event || '-';
            dateEl.textContent = formattedDate;
            timeSlotEl.textContent = data.timeSlotDisplayName || data.timeSlot;
            venueEl.textContent = data.venueName || data.venue || '-';

        } catch (error) {
            console.error('Error parsing registration data:', error);
            window.location.href = '/login';
        }
    }

    /**
     * Format date string to readable format
     */
    function formatDate(dateStr) {
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        return new Date(dateStr).toLocaleDateString('en-US', options);
    }

    // ========================================
    // Admin Functions
    // ========================================

    /**
     * Load all registrations
     */
    async function loadAllRegistrations() {
        try {
            const response = await fetch('/api/registrations');
            const result = await response.json();

            if (result.success) {
                displayRegistrations(result.data);
            } else {
                registrationsListEl.innerHTML = '<p class="no-registrations">Failed to load registrations</p>';
            }
        } catch (error) {
            console.error('Error loading registrations:', error);
            registrationsListEl.innerHTML = '<p class="no-registrations">Failed to load registrations</p>';
        }
    }

    /**
     * Display registrations list
     */
    function displayRegistrations(registrations) {
        if (!registrations || registrations.length === 0) {
            registrationsListEl.innerHTML = '<p class="no-registrations">No registrations yet</p>';
            return;
        }

        const html = registrations.map(reg => `
            <div class="registration-item" data-id="${reg.id}">
                <div class="item-header">
                    <span class="item-id">ID: ${reg.id}</span>
                    <button type="button" class="btn btn-danger delete-btn"
                            data-id="${reg.id}"
                            onclick="window.deleteRegistration('${reg.id}')">
                        Delete
                    </button>
                </div>
                <div class="item-details">
                    <span><strong>Event:</strong> ${reg.eventName || reg.eventDisplayName || reg.event}</span>
                    <span><strong>Type:</strong> ${reg.eventType || reg.eventDisplayName || reg.event}</span>
                    <span><strong>Date:</strong> ${formatDate(reg.date)}</span>
                    <span><strong>Time:</strong> ${reg.timeSlotDisplayName || reg.timeSlot}</span>
                    <span><strong>Venue:</strong> ${reg.venueName || reg.venue || '-'}</span>
                </div>
            </div>
        `).join('');

        registrationsListEl.innerHTML = html;
    }

    /**
     * Search registrations by email
     */
    async function searchByEmail() {
        const email = searchEmailInput.value.trim();

        if (!email) {
            searchErrorEl.textContent = 'Please enter an email to search';
            searchResultsEl.innerHTML = '';
            return;
        }

        searchErrorEl.textContent = '';

        try {
            const response = await fetch(`/api/registrations/search?email=${encodeURIComponent(email)}`);
            const result = await response.json();

            if (result.success) {
                displaySearchResults(result.data);
            } else {
                searchErrorEl.textContent = result.error || 'Search failed';
                searchResultsEl.innerHTML = '';
            }
        } catch (error) {
            console.error('Error searching:', error);
            searchErrorEl.textContent = 'Search failed. Please try again.';
        }
    }

    /**
     * Display search results
     */
    function displaySearchResults(results) {
        if (!results || results.length === 0) {
            searchResultsEl.innerHTML = '<p class="no-registrations">No registrations found</p>';
            return;
        }

        const html = results.map(reg => `
            <div class="search-result-item">
                <div class="detail-row">
                    <span class="detail-label">Event Name:</span>
                    <span class="detail-value">${reg.eventName || reg.eventDisplayName || reg.event}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Event Type:</span>
                    <span class="detail-value">${reg.eventType || reg.eventDisplayName || reg.event}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Date:</span>
                    <span class="detail-value">${formatDate(reg.date)}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Time:</span>
                    <span class="detail-value">${reg.timeSlotDisplayName || reg.timeSlot}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Venue:</span>
                    <span class="detail-value">${reg.venueName || reg.venue || '-'}</span>
                </div>
            </div>
        `).join('');

        searchResultsEl.innerHTML = html;
    }

    /**
     * Delete a registration
     */
    async function deleteRegistration(id) {
        if (!confirm('Are you sure you want to delete this registration?')) {
            return;
        }

        try {
            const response = await fetch(`/api/registrations/${id}`, {
                method: 'DELETE'
            });

            const result = await response.json();

            if (result.success) {
                showToast('Registration deleted successfully', 'success');
                // Remove the item from DOM
                const item = document.querySelector(`.registration-item[data-id="${id}"]`);
                if (item) {
                    item.remove();
                }
                // Reload all registrations to update list
                loadAllRegistrations();
            } else {
                showToast(result.error || 'Failed to delete registration', 'error');
            }
        } catch (error) {
            console.error('Error deleting registration:', error);
            showToast('Failed to delete registration', 'error');
        }
    }

    /**
     * Show toast notification
     */
    function showToast(message, type = 'success') {
        // Remove existing toast
        const existingToast = document.querySelector('.toast');
        if (existingToast) {
            existingToast.remove();
        }

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        // Trigger animation
        setTimeout(() => {
            toast.classList.add('show');
        }, 10);

        // Auto remove after 4 seconds
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 4000);
    }

    function checkUserStatus() {
        const userStr = localStorage.getItem('user');
        const token = localStorage.getItem('token');
        const user = userStr && token ? JSON.parse(userStr) : null;

        if (!user || user.role !== 'admin') {
            adminSection.style.display = 'none';
        }

        if (user) {
            dashboardBtn.style.display = 'block';
            logoutBtn.style.display = 'block';
        }
    }

    function logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
    }

    // ========================================
    // Event Listeners
    // ========================================

    function initEventListeners() {
        // Register another button
        registerAnotherBtn.addEventListener('click', () => {
            sessionStorage.removeItem('registrationData');
            const userStr = localStorage.getItem('user');
            const user = userStr ? JSON.parse(userStr) : null;
            if (user && (user.role === 'organizer' || user.role === 'admin')) {
                window.location.href = '/book';
            } else if (user && user.role === 'student') {
                window.location.href = '/dashboard';
            } else {
                window.location.href = '/login';
            }
        });

        // Dashboard button
        dashboardBtn.addEventListener('click', () => {
            window.location.href = '/dashboard';
        });

        // Logout button
        logoutBtn.addEventListener('click', logout);

        if (adminSection.style.display !== 'none') {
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
        }
    }

    // ========================================
    // Initialize
    // ========================================

    function init() {
        checkUserStatus();
        displayRegistrationData();
        if (adminSection.style.display !== 'none') {
            loadAllRegistrations();
        }
        initEventListeners();

        // Expose delete function globally for onclick handlers
        window.deleteRegistration = deleteRegistration;
    }

    // Run when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
