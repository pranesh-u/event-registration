/**
 * Event Booking Form Handler (For Organizers)
 */

(function() {
    'use strict';

    // DOM Elements
    const form = document.getElementById('bookingForm');
    const eventNameInput = document.getElementById('eventName');
    const eventTypeSelect = document.getElementById('eventType');
    const eventDateInput = document.getElementById('eventDate');
    const timeSlotSelect = document.getElementById('timeSlot');
    const venueSelect = document.getElementById('venue');
    const submitBtn = document.getElementById('submitBtn');
    const resetBtn = document.getElementById('resetBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const dashboardBtn = document.getElementById('dashboardBtn');
    const loginFooter = document.getElementById('loginFooter');

    // Error message elements
    const errorElements = {
        eventName: document.getElementById('eventNameError'),
        eventType: document.getElementById('eventTypeError'),
        eventDate: document.getElementById('eventDateError'),
        timeSlot: document.getElementById('timeSlotError'),
        venue: document.getElementById('venueError')
    };

    // Capacity info elements
    const venueCapacityEl = document.getElementById('venueCapacity');

    // Store venues data and current user
    let venuesData = [];
    let currentUser = null;
    let isLoggedIn = false;

    // ========================================
    // Check User Status
    // ========================================

    function checkUserStatus() {
        const userStr = localStorage.getItem('user');
        const token = localStorage.getItem('token');

        if (userStr && token) {
            try {
                currentUser = JSON.parse(userStr);
                isLoggedIn = true;
                logoutBtn.style.display = 'block';
                dashboardBtn.style.display = 'block';
                loginFooter.style.display = 'none';
            } catch (e) {
                currentUser = null;
                isLoggedIn = false;
                logoutBtn.style.display = 'none';
                dashboardBtn.style.display = 'none';
                loginFooter.style.display = 'block';
            }
        } else {
            logoutBtn.style.display = 'none';
            dashboardBtn.style.display = 'none';
            loginFooter.style.display = 'block';
        }
    }

    // ========================================
    // Load Venues
    // ========================================

    async function loadVenues() {
        try {
            const response = await fetch('/api/venues');
            const result = await response.json();
            if (result.success && result.data) {
                venuesData = result.data;
                populateVenueSelect();
            }
        } catch (error) {
            console.error('Error loading venues:', error);
        }
    }

    function populateVenueSelect() {
        venueSelect.innerHTML = '<option value="">Select a venue</option>';
        venuesData.forEach(venue => {
            const option = document.createElement('option');
            option.value = venue.key;
            option.textContent = `${venue.name} (Capacity: ${venue.capacity})`;
            option.dataset.capacity = venue.capacity;
            venueSelect.appendChild(option);
        });
    }

    // ========================================
    // Check Venue Availability
    // ========================================

    async function checkAvailability() {
        const venue = venueSelect.value;
        const eventDate = eventDateInput.value;
        const timeSlot = timeSlotSelect.value;

        if (!venue || !eventDate || !timeSlot) {
            venueCapacityEl.textContent = '';
            return;
        }

        try {
            const params = new URLSearchParams({ venue, date: eventDate, timeSlot });
            const response = await fetch(`/api/venues/availability?${params}`);
            const result = await response.json();

            if (result.success) {
                const { capacity, bookedSeats, availableSeats } = result.data;
                venueCapacityEl.textContent = `Capacity: ${capacity} | Booked: ${bookedSeats} | Available: ${availableSeats}`;
            }
        } catch (error) {
            console.error('Error checking availability:', error);
        }
    }

    // ========================================
    // Validation Rules
    // ========================================

    function validateEventName(value) {
        if (!value || value.trim().length < 2) {
            return 'Event name is required (minimum 2 characters)';
        }
        return null;
    }

    function validateEventType(value) {
        const validTypes = ['tech-talk', 'workshop', 'seminar'];
        if (!value || !validTypes.includes(value)) {
            return 'Please select a valid event type';
        }
        return null;
    }

    function validateEventDate(value) {
        if (!value) {
            return 'Please select a date';
        }
        const selectedDate = new Date(value);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (selectedDate <= today) {
            return 'Please select a future date';
        }
        return null;
    }

    function validateTimeSlot(value) {
        const validTimeSlots = ['morning', 'afternoon', 'evening'];
        if (!value || !validTimeSlots.includes(value)) {
            return 'Please select a time slot';
        }
        return null;
    }

    function validateVenue(value) {
        if (!value) {
            return 'Please select a venue';
        }
        return null;
    }

    // ========================================
    // Field Validation & UI Updates
    // ========================================

    function showFieldError(fieldName, message) {
        const input = document.getElementById(fieldName);
        const errorEl = errorElements[fieldName];

        if (input) {
            input.classList.add('error');
            input.classList.remove('valid');
        }
        if (errorEl) {
            errorEl.textContent = message || '';
        }
    }

    function clearFieldError(fieldName) {
        const input = document.getElementById(fieldName);
        const errorEl = errorElements[fieldName];

        if (input) {
            input.classList.remove('error');
        }
        if (errorEl) {
            errorEl.textContent = '';
        }
    }

    function markFieldValid(fieldName) {
        const input = document.getElementById(fieldName);
        const errorEl = errorElements[fieldName];

        if (input && input.value.trim()) {
            input.classList.remove('error');
            input.classList.add('valid');
        }
        if (errorEl) {
            errorEl.textContent = '';
        }
    }

    function validateField(fieldName) {
        const validators = {
            eventName: () => validateEventName(eventNameInput.value),
            eventType: () => validateEventType(eventTypeSelect.value),
            eventDate: () => validateEventDate(eventDateInput.value),
            timeSlot: () => validateTimeSlot(timeSlotSelect.value),
            venue: () => validateVenue(venueSelect.value)
        };

        const validator = validators[fieldName];
        if (!validator) return true;

        const error = validator();
        if (error) {
            showFieldError(fieldName, error);
            return false;
        } else {
            clearFieldError(fieldName);
            markFieldValid(fieldName);
            return true;
        }
    }

    function validateForm() {
        let isValid = true;

        const fields = ['eventName', 'eventType', 'eventDate', 'timeSlot', 'venue'];

        fields.forEach(field => {
            if (!validateField(field)) {
                isValid = false;
            }
        });

        return isValid;
    }

    function clearAllErrors() {
        Object.keys(errorElements).forEach(field => {
            clearFieldError(field);
        });
    }

    // ========================================
    // Date Input - Set minimum date to tomorrow
    // ========================================

    function setMinDate() {
        const today = new Date();
        today.setDate(today.getDate() + 1);
        const minDate = today.toISOString().split('T')[0];
        eventDateInput.setAttribute('min', minDate);
    }

    // ========================================
    // Form Submission
    // ========================================

    async function handleSubmit(event) {
        event.preventDefault();

        if (!validateForm()) {
            const firstError = form.querySelector('.error');
            if (firstError) {
                firstError.focus();
            }
            return;
        }

        const formData = {
            eventName: eventNameInput.value.trim(),
            eventType: eventTypeSelect.value,
            eventDate: eventDateInput.value,
            timeSlot: timeSlotSelect.value,
            venue: venueSelect.value
        };

        setLoading(true);

        try {
            const token = localStorage.getItem('token');

            const headers = {
                'Content-Type': 'application/json'
            };
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            const response = await fetch('/api/register', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (response.ok && result.success) {
                sessionStorage.setItem('registrationData', JSON.stringify(result.data));
                window.location.href = '/success';
            } else {
                if (result.errors) {
                    handleServerErrors(result.errors);
                } else {
                    showToast('Booking failed. Please try again.', 'error');
                }
            }
        } catch (error) {
            console.error('Booking error:', error);
            showToast('Network error. Please check your connection.', 'error');
        } finally {
            setLoading(false);
        }
    }

    function handleServerErrors(errors) {
        const errorFieldMap = {
            eventName: 'eventName',
            eventType: 'eventType',
            eventDate: 'eventDate',
            timeSlot: 'timeSlot',
            venue: 'venue'
        };

        Object.keys(errors).forEach(key => {
            const field = errorFieldMap[key];
            if (field) {
                showFieldError(field, errors[key]);
            }
        });

        if (errors.server) {
            showToast(errors.server, 'error');
        }
    }

    function setLoading(isLoading) {
        if (isLoading) {
            submitBtn.classList.add('loading');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Booking...';
        } else {
            submitBtn.classList.remove('loading');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Book Venue';
        }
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

    // ========================================
    // Event Listeners
    // ========================================

    function initEventListeners() {
        form.addEventListener('submit', handleSubmit);

        resetBtn.addEventListener('click', () => {
            clearAllErrors();
            form.querySelectorAll('.valid').forEach(el => {
                el.classList.remove('valid');
            });
            venueCapacityEl.textContent = '';
        });

        logoutBtn.addEventListener('click', logout);

        dashboardBtn.addEventListener('click', () => {
            window.location.href = '/dashboard';
        });

        // Real-time validation on blur
        const inputs = form.querySelectorAll('.form-control');
        inputs.forEach(input => {
            input.addEventListener('blur', () => {
                const fieldName = input.name || input.id;
                if (input.value || input.required) {
                    validateField(fieldName);
                }
            });

            input.addEventListener('input', () => {
                const fieldName = input.name || input.id;
                if (errorElements[fieldName] && errorElements[fieldName].textContent) {
                    clearFieldError(fieldName);
                }
            });
        });

        // Availability check triggers
        [venueSelect, eventDateInput, timeSlotSelect].forEach(el => {
            el.addEventListener('change', () => {
                checkAvailability();
                if (venueSelect.value && eventDateInput.value && timeSlotSelect.value) {
                    validateField('venue');
                }
            });
        });
    }

    // ========================================
    // Initialize
    // ========================================

    function init() {
        checkUserStatus();
        setMinDate();
        loadVenues();
        initEventListeners();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
