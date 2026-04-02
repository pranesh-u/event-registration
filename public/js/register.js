/**
 * User Registration Page Handler
 */

(function() {
    'use strict';

    const form = document.getElementById('registerForm');
    const usernameInput = document.getElementById('username');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const roleSelect = document.getElementById('role');
    const submitBtn = document.getElementById('submitBtn');

    const errorElements = {
        username: document.getElementById('usernameError'),
        email: document.getElementById('emailError'),
        password: document.getElementById('passwordError'),
        role: document.getElementById('roleError')
    };

    function validateUsername(value) {
        if (!value || value.trim().length < 3) {
            return 'Username must be at least 3 characters';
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

    function validatePassword(value) {
        if (!value || value.length < 6) {
            return 'Password must be at least 6 characters';
        }
        return null;
    }

    function validateRole(value) {
        const validRoles = ['student', 'organizer'];
        if (!value || !validRoles.includes(value)) {
            return 'Please select a role';
        }
        return null;
    }

    function showFieldError(fieldName, message) {
        const input = document.getElementById(fieldName);
        const errorEl = errorElements[fieldName];
        if (input) {
            input.classList.add('error');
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

    function validateForm() {
        let isValid = true;

        const fields = ['username', 'email', 'password', 'role'];

        fields.forEach(field => {
            const input = document.getElementById(field);
            const value = input.value;

            let error = null;
            if (field === 'username') error = validateUsername(value);
            if (field === 'email') error = validateEmail(value);
            if (field === 'password') error = validatePassword(value);
            if (field === 'role') error = validateRole(value);

            if (error) {
                showFieldError(field, error);
                isValid = false;
            } else {
                clearFieldError(field);
            }
        });

        return isValid;
    }

    function setLoading(isLoading) {
        if (isLoading) {
            submitBtn.classList.add('loading');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Creating account...';
        } else {
            submitBtn.classList.remove('loading');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Create Account';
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

    async function handleSubmit(event) {
        event.preventDefault();

        if (!validateForm()) {
            return;
        }

        const formData = {
            username: usernameInput.value.trim(),
            email: emailInput.value.trim(),
            password: passwordInput.value,
            role: roleSelect.value
        };

        setLoading(true);

        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (response.ok && result.success) {
                // Store token and user data
                localStorage.setItem('token', result.data.token);
                localStorage.setItem('user', JSON.stringify({
                    id: result.data.id,
                    username: result.data.username,
                    email: result.data.email,
                    role: result.data.role
                }));

                showToast('Account created successfully! Redirecting...', 'success');

                // Redirect to dashboard
                setTimeout(() => {
                    window.location.href = '/dashboard';
                }, 500);
            } else {
                if (result.errors) {
                    if (result.errors.username) {
                        showFieldError('username', result.errors.username);
                    }
                    if (result.errors.email) {
                        showFieldError('email', result.errors.email);
                    }
                    if (result.errors.password) {
                        showFieldError('password', result.errors.password);
                    }
                    if (result.errors.role) {
                        showFieldError('role', result.errors.role);
                    }
                } else {
                    showToast(result.error || 'Registration failed. Please try again.', 'error');
                }
            }
        } catch (error) {
            console.error('Registration error:', error);
            showToast('Network error. Please check your connection.', 'error');
        } finally {
            setLoading(false);
        }
    }

    function init() {
        // Check if already logged in
        const token = localStorage.getItem('token');
        const user = localStorage.getItem('user');

        if (token && user) {
            window.location.href = '/dashboard';
            return;
        }

        form.addEventListener('submit', handleSubmit);

        // Clear errors on input
        const inputs = [usernameInput, emailInput, passwordInput, roleSelect];
        inputs.forEach(input => {
            input.addEventListener('input', () => {
                const fieldName = input.id;
                if (errorElements[fieldName] && errorElements[fieldName].textContent) {
                    clearFieldError(fieldName);
                }
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
