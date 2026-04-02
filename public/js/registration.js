/**
 * Event Registration Form Handler
 * Handles form validation, submission, and error display
 */

(function() {
    'use strict';

    // DOM Elements
    const form = document.getElementById('registrationForm');
    const fullNameInput = document.getElementById('fullName');
    const emailInput = document.getElementById('email');
    const phoneInput = document.getElementById('phone');
    const eventSelect = document.getElementById('event');
    const dateInput = document.getElementById('date');
    const timeSlotSelect = document.getElementById('timeSlot');
    const venueSelect = document.getElementById('venue');
    const seatsInput = document.getElementById('seats');
    const seatsFormGroup = document.getElementById('seatsFormGroup');
    const termsCheckbox = document.getElementById('terms');
    const submitBtn = document.getElementById('submitBtn');
    const resetBtn = document.getElementById('resetBtn');

    // Error message elements
    const errorElements = {
        fullName: document.getElementById('fullNameError'),
        email: document.getElementById('emailError'),
        phone: document.getElementById('phoneError'),
        event: document.getElementById('eventError'),
        date: document.getElementById('dateError'),
        timeSlot: document.getElementById('timeSlotError'),
        venue: document.getElementById('venueError'),
        seats: document.getElementById('seatsError'),
        terms: document.getElementById('termsError')
    };

    // Capacity info elements
    const venueCapacityEl = document.getElementById('venueCapacity');
    const seatsAvailabilityEl = document.getElementById('seatsAvailability');

    // Store venues data and current user
    let venuesData = [];
    let currentUser = null;
    let isOrganizerUser = false;

    // ========================================
    // Check User Role
    // ========================================

    function checkUserRole() {
        const userStr = localStorage.getItem('user');
        if (userStr) {
            try {
                currentUser = JSON.parse(userStr);
                isOrganizerUser = currentUser.role === 'organizer' || currentUser.role === 'admin';
            } catch (e) {
                currentUser = null;
                isOrganizerUser = false;
            }
        }

        // Hide seats field for organizers
        if (isOrganizerUser && seatsFormGroup) {
            seatsFormGroup.style.display = 'none';
            seatsInput.removeAttribute('required');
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
        const date = dateInput.value;
        const timeSlot = timeSlotSelect.value;

        if (!venue || !date || !timeSlot) {
            venueCapacityEl.textContent = '';
            seatsAvailabilityEl.textContent = '';
            return;
        }

        try {
            const params = new URLSearchParams({ venue, date, timeSlot });
            const response = await fetch(`/api/venues/availability?${params}`);
            const result = await response.json();

            if (result.success) {
                const { capacity, bookedSeats, availableSeats } = result.data;
                venueCapacityEl.textContent = `Capacity: ${capacity} | Booked: ${bookedSeats} | Available: ${availableSeats}`;

                // Set max attribute on seats input
                const maxSeats = Math.min(5, availableSeats);
                seatsInput.max = maxSeats;
                seatsInput.placeholder = `Enter seats (1-${maxSeats})`;

                // Check if current input exceeds availability
                const currentSeats = parseInt(seatsInput.value, 10);
                if (seatsInput.value && currentSeats > availableSeats) {
                    seatsAvailabilityEl.textContent = `Only ${availableSeats} seats available`;
                    seatsAvailabilityEl.style.color = 'var(--error-color)';
                } else if (seatsInput.value && currentSeats <= availableSeats) {
                    seatsAvailabilityEl.textContent = `${availableSeats} seats available`;
                    seatsAvailabilityEl.style.color = 'var(--text-secondary)';
                } else {
                    seatsAvailabilityEl.textContent = '';
                }
            }
        } catch (error) {
            console.error('Error checking availability:', error);
        }
    }

    // ========================================
    // Validation Rules
    // ========================================

    function validateFullName(value) {
        if (!value || value.trim().length < 2) {
            return 'Full Name is required (minimum 2 characters)';
        }
        return null;
    }

    function validateEmail(value) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!value || !emailRegex.test(value)) {
            return 'Please enter a valid email address';
        }
        return null;
    }

    function validatePhone(value) {
        const phoneRegex = /^\d{10}$/;
        if (!value || !phoneRegex.test(value)) {
            return 'Phone number must be exactly 10 digits';
        }
        return null;
    }

    function validateEvent(value) {
        const validEvents = ['tech-talk', 'workshop', 'seminar'];
        if (!value || !validEvents.includes(value)) {
            return 'Please select a valid event';
        }
        return null;
    }

    function validateDate(value) {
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

    function validateSeats(value) {
        const seatCount = parseInt(value, 10);
        const maxSeats = parseInt(seatsInput.max, 10) || 5;

        if (!value || isNaN(seatCount) || seatCount < 1) {
            return 'Please enter at least 1 seat';
        }
        if (seatCount > 5) {
            return 'Maximum 5 seats per registration';
        }
        if (seatCount > maxSeats) {
            return `Only ${maxSeats} seats available for this venue/time`;
        }
        return null;
    }

    function validateVenue(value) {
        if (!value) {
            return 'Please select a venue';
        }
        return null;
    }

    function validateTerms(checked) {
        if (!checked) {
            return 'You must agree to the Terms & Conditions';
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
        // Skip seats validation for organizers
        if (fieldName === 'seats' && isOrganizerUser) return true;

        const validators = {
            fullName: () => validateFullName(fullNameInput.value),
            email: () => validateEmail(emailInput.value),
            phone: () => validatePhone(phoneInput.value),
            event: () => validateEvent(eventSelect.value),
            date: () => validateDate(dateInput.value),
            timeSlot: () => validateTimeSlot(timeSlotSelect.value),
            venue: () => validateVenue(venueSelect.value),
            seats: () => validateSeats(seatsInput.value),
            terms: () => validateTerms(termsCheckbox.checked)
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

        // Base fields for everyone
        const fields = ['fullName', 'email', 'phone', 'event', 'date', 'timeSlot', 'venue', 'terms'];

        // Add seats for non-organizers
        if (!isOrganizerUser) {
            fields.splice(fields.indexOf('terms'), 0, 'seats');
        }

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
        dateInput.setAttribute('min', minDate);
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
            fullName: fullNameInput.value.trim(),
            email: emailInput.value.trim(),
            phone: phoneInput.value.trim(),
            event: eventSelect.value,
            date: dateInput.value,
            timeSlot: timeSlotSelect.value,
            venue: venueSelect.value
        };

        // Only include seats for non-organizers
        if (!isOrganizerUser) {
            formData.seats = parseInt(seatsInput.value, 10);
        }

        setLoading(true);

        try {
            // Get token from localStorage if available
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
                    showToast('Registration failed. Please try again.', 'error');
                }
            }
        } catch (error) {
            console.error('Registration error:', error);
            showToast('Network error. Please check your connection.', 'error');
        } finally {
            setLoading(false);
        }
    }

    function handleServerErrors(errors) {
        const errorFieldMap = {
            fullName: 'fullName',
            email: 'email',
            phone: 'phone',
            event: 'event',
            date: 'date',
            timeSlot: 'timeSlot',
            venue: 'venue',
            seats: 'seats',
            duplicate: 'email'
        };

        Object.keys(errors).forEach(key => {
            const field = errorFieldMap[key];
            if (field) {
                showFieldError(field, errors[key]);
            }
        });

        if (errors.duplicate) {
            showFieldError('email', errors.duplicate);
        }

        if (errors.server) {
            showToast(errors.server, 'error');
        }
    }

    function setLoading(isLoading) {
        if (isLoading) {
            submitBtn.classList.add('loading');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Registering...';
        } else {
            submitBtn.classList.remove('loading');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Register';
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
            seatsAvailabilityEl.textContent = '';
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

        // Phone input - only allow digits
        phoneInput.addEventListener('input', (e) => {
            e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
        });

        // Seats input - only allow digits
        seatsInput.addEventListener('input', (e) => {
            e.target.value = e.target.value.replace(/\D/g, '');
        });

        // Terms checkbox validation
        termsCheckbox.addEventListener('change', () => {
            if (termsCheckbox.checked) {
                clearFieldError('terms');
            }
        });

        // Availability check triggers
        [venueSelect, dateInput, timeSlotSelect].forEach(el => {
            el.addEventListener('change', () => {
                checkAvailability();
                if (venueSelect.value && dateInput.value && timeSlotSelect.value) {
                    validateField('venue');
                }
            });
        });
    }

    // ========================================
    // Initialize
    // ========================================

    function init() {
        checkUserRole();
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
