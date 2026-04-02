/**
 * Login Page Handler
 */

(function() {
    'use strict';

    const form = document.getElementById('loginForm');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const submitBtn = document.getElementById('submitBtn');

    const errorElements = {
        email: document.getElementById('emailError'),
        password: document.getElementById('passwordError')
    };

    function validateEmail(value) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!value || !emailRegex.test(value)) {
            return 'Please enter a valid email address';
        }
        return null;
    }

    function validatePassword(value) {
        if (!value) {
            return 'Password is required';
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

        const emailError = validateEmail(emailInput.value);
        if (emailError) {
            showFieldError('email', emailError);
            isValid = false;
        } else {
            clearFieldError('email');
        }

        const passwordError = validatePassword(passwordInput.value);
        if (passwordError) {
            showFieldError('password', passwordError);
            isValid = false;
        } else {
            clearFieldError('password');
        }

        return isValid;
    }

    function setLoading(isLoading) {
        if (isLoading) {
            submitBtn.classList.add('loading');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Logging in...';
        } else {
            submitBtn.classList.remove('loading');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Login';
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
            email: emailInput.value.trim(),
            password: passwordInput.value
        };

        setLoading(true);

        try {
            const response = await fetch('/api/auth/login', {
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

                showToast('Login successful! Redirecting...', 'success');

                // Redirect based on role
                setTimeout(() => {
                    if (result.data.role === 'admin') {
                        window.location.href = '/admin';
                    } else {
                        window.location.href = '/dashboard';
                    }
                }, 500);
            } else {
                if (result.error) {
                    showToast(result.error, 'error');
                }
            }
        } catch (error) {
            console.error('Login error:', error);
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
            try {
                const userData = JSON.parse(user);
                if (userData.role === 'admin') {
                    window.location.href = '/admin';
                } else {
                    window.location.href = '/dashboard';
                }
            } catch (e) {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
            }
        }

        form.addEventListener('submit', handleSubmit);

        // Clear errors on input
        [emailInput, passwordInput].forEach(input => {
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
