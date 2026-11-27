const form = document.getElementById('authForm');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = document.getElementById('authError');
  const button = form.querySelector('button[type=submit]');
  const original = button.innerHTML;
  error.hidden = true;
  button.disabled = true;
  button.textContent = 'Please wait…';
  try {
    const payload = Object.fromEntries(new FormData(form).entries());
    const result = await fetch(form.dataset.mode === 'register' ? '/register' : '/login', {
      method: 'POST',
      headers: {'Content-Type':'application/json','X-CSRF-Token':document.querySelector('meta[name="csrf-token"]').content},
      body: JSON.stringify(payload)
    });
    const data = await result.json();
    if (!result.ok) throw new Error(data.error || 'Could not sign in.');
    window.location.assign(data.redirect || '/dashboard');
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
    button.disabled = false;
    button.innerHTML = original;
  }
});
