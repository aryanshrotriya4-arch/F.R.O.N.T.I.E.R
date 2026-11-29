
/* F.R.O.N.T.I.E.R — administrator debate moderation */

(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);

  const form = $('#debateModerationLogin');
  const output = $('#debateReports');
  const status = $('#debateModerationStatus');

  if (!form || !output) return;

  // Kept in memory only. Never write this key to localStorage.
  let adminKey = '';

  const escapeHTML = value =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));

  async function adminRequest(path, method = 'GET', body) {
    const response = await fetch(`/api/admin${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Administrator request failed.');
    }

    return data;
  }

  async function loadReports() {
    status.textContent = 'Loading reports...';

    try {
      const reports = await adminRequest('/debate-reports', 'GET');

      output.hidden = false;

      if (!reports.length) {
        output.innerHTML =
          '<div class="empty-state">There are no pending debate reports.</div>';

        status.textContent = 'Moderation desk connected.';
        return;
      }

      output.innerHTML = reports.map(report => `
        <article class="admin-row">

          <div class="panel-top">
            <span class="tag">REPORTED MESSAGE</span>
            <span class="tiny">${escapeHTML(report.reason)}</span>
          </div>

          <h4>${escapeHTML(report.room_title)}</h4>

          <p>
            Message by ${escapeHTML(report.author_name)}
          </p>

          <blockquote class="debate-reported-message">
            ${escapeHTML(report.message_body)}
          </blockquote>

          <p class="tiny">
            Reported by ${escapeHTML(report.reporter_name)}
          </p>

          <div class="admin-actions">

            <button
              class="btn btn-gold"
              type="button"
              data-mod-action="hide"
              data-message-id="${Number(report.message_id)}"
              data-report-id="${Number(report.report_id)}">
              Hide message
            </button>

            <button
              class="btn btn-outline"
              type="button"
              data-mod-action="dismiss"
              data-report-id="${Number(report.report_id)}">
              Dismiss report
            </button>

          </div>

        </article>
      `).join('');

      status.textContent = `${reports.length} pending report(s).`;

    } catch (error) {
      status.textContent = error.message;
      output.hidden = true;
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();

    adminKey = new FormData(form).get('key');

    await loadReports();
  });

  output.addEventListener('click', async event => {
    const button = event.target.closest('[data-mod-action]');
    if (!button) return;

    button.disabled = true;

    try {
      const reportId = Number(button.dataset.reportId);

      if (button.dataset.modAction === 'hide') {
        await adminRequest('/debate-message-review', 'POST', {
          messageId: Number(button.dataset.messageId),
          decision: 'hidden'
        });
      }

      await adminRequest('/debate-report-review', 'POST', {
        reportId,
        decision:
          button.dataset.modAction === 'hide'
            ? 'actioned'
            : 'dismissed'
      });

      status.textContent = 'Moderation action completed.';

      await loadReports();

    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });

})();
