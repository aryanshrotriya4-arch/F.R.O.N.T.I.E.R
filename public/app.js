
/* F.R.O.N.T.I.E.R — shared browser application
   Place at: public/app.js
   Uses the existing server API. Never put admin secrets in this file. */
(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const store = {
    token: localStorage.getItem('frontier_token') || '',
    member: safeJSON(localStorage.getItem('frontier_member')),
    adminKey: '',
    data: null,
    clans: [],
    archiveCategory: 'All Time',
    language: localStorage.getItem('frontier_language') || 'en'
  };

  function safeJSON(value) {
    try { return value ? JSON.parse(value) : null; }
    catch { return null; }
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    }[c]));
  }

  function notify(message, isError = false) {
    const toast = $('#toast') || $('#frontierToast');
    if (!toast) {
      console[isError ? 'error' : 'log'](message);
      return;
    }
    toast.textContent = message;
    toast.classList.add('show');
    toast.setAttribute('role', 'status');
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };

    if (options.body && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    if (store.token) {
      headers.Authorization = `Bearer ${store.token}`;
    }

    const response = await fetch(`/api${path}`, {
      ...options,
      headers
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        payload.error || payload.message || `Request failed (${response.status})`
      );
    }

    return payload;
  }

  async function adminRequest(path, method = 'POST', body) {
    const response = await fetch(`/api/admin${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': store.adminKey
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.error || payload.message || 'Administrator request failed');
    }

    return payload;
  }

  // Interface translations.
  // Member-written content is not automatically translated.
  const translations = {
    en: {
      home:'Home', polls:'Polls', forum:'Forum',
      debates:'Debates', board:'The Board',
      archive:'Archive', clans:'Clans',
      membership:'Membership', administration:'Administration',
      signIn:'Sign in', join:'Apply for membership',
      loading:'Loading…', requestJoin:'Request to join',
      flipHint:'Select to explore',
      noClans:'No approved clans yet. Be the first to propose one.',
      submit:'Submit', close:'Close'
    },
    hi: {
      home:'होम', polls:'मतदान', forum:'मंच',
      debates:'वाद-विवाद', board:'बोर्ड',
      archive:'अभिलेखागार', clans:'क्लैन',
      membership:'सदस्यता', administration:'प्रशासन',
      signIn:'साइन इन', join:'सदस्यता के लिए आवेदन',
      loading:'लोड हो रहा है…',
      requestJoin:'जुड़ने का अनुरोध',
      flipHint:'जानने के लिए चुनें',
      noClans:'अभी कोई स्वीकृत क्लैन नहीं है।',
      submit:'जमा करें', close:'बंद करें'
    },
    fr: {
      home:'Accueil', polls:'Sondages', forum:'Forum',
      debates:'Débats', board:'Le conseil',
      archive:'Archives', clans:'Clans',
      membership:'Adhésion', administration:'Administration',
      signIn:'Connexion', join:'Demander son adhésion',
      loading:'Chargement…',
      requestJoin:'Demander à rejoindre',
      flipHint:'Sélectionner pour découvrir',
      noClans:'Aucun clan approuvé pour le moment.',
      submit:'Envoyer', close:'Fermer'
    },
    de: {
      home:'Startseite', polls:'Umfragen', forum:'Forum',
      debates:'Debatten', board:'Der Vorstand',
      archive:'Archiv', clans:'Clans',
      membership:'Mitgliedschaft', administration:'Verwaltung',
      signIn:'Anmelden', join:'Mitgliedschaft beantragen',
      loading:'Wird geladen…',
      requestJoin:'Beitritt anfragen',
      flipHint:'Zum Entdecken auswählen',
      noClans:'Noch keine genehmigten Clans.',
      submit:'Absenden', close:'Schließen'
    }
  };

  const tr = key =>
    (translations[store.language] || translations.en)[key] ||
    translations.en[key] ||
    key;

  function applyLanguage(language) {
    store.language = translations[language] ? language : 'en';
    localStorage.setItem('frontier_language', store.language);

    $$('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      if (tr(key)) el.textContent = tr(key);
    });

    $$('[data-i18n-placeholder]').forEach(el => {
      const key = el.dataset.i18nPlaceholder;
      if (tr(key)) el.placeholder = tr(key);
    });

    $$('[data-language]').forEach(el => {
      el.value = store.language;
    });

    document.documentElement.lang = store.language;

    document.dispatchEvent(
      new CustomEvent('frontier:language', {
        detail: { language: store.language }
      })
    );
  }

  function setupLanguage() {
    $$('[data-language], #languageSelect, #languageSwitcher').forEach(el => {
      el.value = store.language;
      el.addEventListener('change', () => applyLanguage(el.value));
    });

    applyLanguage(store.language);
  }

  // Shared modal system.
  function openModal(type, kind = 'forum') {
    const backdrop = $('#modalBackdrop');
    const title = $('#modalTitle');
    const intro = $('#modalIntro');
    const content = $('#modalContent');

    if (!backdrop || !title || !intro || !content) {
      notify('This page does not contain the shared dialog.');
      return;
    }

    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (type === 'join') renderApplyForm(title, intro, content);
    else if (type === 'login') renderLoginForm(title, intro, content);
    else if (type === 'contribute') {
      renderContributionForm(title, intro, content, kind);
    }
    else if (type === 'admin') renderAdminLogin(title, intro, content);
    else if (type === 'clan') renderClanProposal(title, intro, content);
  }

  function closeModal() {
    const backdrop = $('#modalBackdrop');
    if (!backdrop) return;

    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  // Membership application.
  function renderApplyForm(title, intro, content) {
    title.innerHTML = 'Become a <em>member.</em>';

    intro.textContent =
      'Submit an application for review. Use a display name and do not include private details in public contributions.';

    content.innerHTML = `
      <form id="frontierApply">
        <div class="form-grid">

          <div class="field">
            <label>DISPLAY NAME</label>
            <input name="displayName" maxlength="35" required>
          </div>

          <div class="field">
            <label>EMAIL ADDRESS</label>
            <input name="email" type="email" required autocomplete="email">
          </div>

          <div class="field">
            <label>AGE RANGE</label>
            <select name="ageBand" required>
              <option value="">Select range</option>
              <option>Under 13</option>
              <option>13–15</option>
              <option>16–17</option>
              <option>18 or older</option>
            </select>
          </div>

          <div class="field">
            <label>CREATE PASSWORD</label>
            <input name="password" type="password"
              minlength="10" required autocomplete="new-password">
          </div>

          <div class="field full">
            <label>WHY DO YOU WANT TO JOIN?</label>
            <textarea name="reason" minlength="25"
              maxlength="700" required></textarea>
          </div>

        </div>

        <p class="form-hint">
          Your email is used for account access and is not displayed publicly.
          Use a unique password.
        </p>

        <button class="btn btn-gold form-submit" type="submit">
          Send application ↗
        </button>
      </form>

      <div class="switch-line">
        Already approved?
        <button type="button" data-switch="login">Sign in</button>
      </div>
    `;

    $('#frontierApply').addEventListener('submit', async e => {
      e.preventDefault();

      const button = $('button[type="submit"]', e.currentTarget);
      button.disabled = true;

      try {
        const result = await request('/apply', {
          method: 'POST',
          body: JSON.stringify(
            Object.fromEntries(new FormData(e.currentTarget))
          )
        });

        content.innerHTML = `
          <div class="notice">
            ${esc(result.message || 'Application received.')}
          </div>

          <div class="member-summary">
            <span class="eyebrow">APPLICATION REFERENCE</span>
            <div class="member-code">
              ${esc(result.application?.member_code || 'PENDING')}
            </div>
            <p class="tiny">Keep this reference for your records.</p>
            <span class="tag">STATUS: PENDING REVIEW</span>
          </div>
        `;

        intro.textContent =
          'Your application has reached the membership office.';

      } catch (error) {
        notify(error.message, true);
        button.disabled = false;
      }
    });
  }

  // Member sign-in.
  function renderLoginForm(title, intro, content) {
    title.innerHTML = 'Member <em>sign in.</em>';
    intro.textContent = 'Sign in with your approved membership account.';

    content.innerHTML = `
      <form id="frontierLogin">
        <div class="field">
          <label>EMAIL ADDRESS</label>
          <input name="email" type="email" required autocomplete="username">
        </div>

        <div class="field">
          <label>PASSWORD</label>
          <input name="password" type="password"
            required autocomplete="current-password">
        </div>

        <button class="btn btn-gold form-submit" type="submit">
          Sign in ↗
        </button>
      </form>

      <div class="switch-line">
        Not a member yet?
        <button type="button" data-switch="join">Apply here</button>
      </div>
    `;

    $('#frontierLogin').addEventListener('submit', async e => {
      e.preventDefault();

      try {
        const result = await request('/login', {
          method: 'POST',
          body: JSON.stringify(
            Object.fromEntries(new FormData(e.currentTarget))
          )
        });

        store.token = result.token;
        store.member = result.member;

        localStorage.setItem('frontier_token', result.token);
        localStorage.setItem(
          'frontier_member',
          JSON.stringify(result.member)
        );

        closeModal();
        renderMemberControls();

        notify(`Welcome, ${result.member.name || 'member'}.`);

      } catch (error) {
        notify(error.message, true);
      }
    });
  }

  // Forum and debate submission.
  function renderContributionForm(title, intro, content, kind) {
    const isDebate = kind === 'debate';

    title.innerHTML = isDebate
      ? 'Propose a <em>debate.</em>'
      : 'Submit an <em>argument.</em>';

    intro.textContent =
      'Contributions are reviewed before publication.';

    content.innerHTML = `
      <form id="frontierContribution">

        <input type="hidden" name="kind"
          value="${isDebate ? 'debate' : 'forum'}">

        <div class="field">
          <label>TITLE</label>
          <input name="title" maxlength="100" required>
        </div>

        ${isDebate ? `
          <div class="field">
            <label>POSITION</label>
            <select name="stance">
              <option>Proposition</option>
              <option>Opposition</option>
              <option>Open question</option>
            </select>
          </div>
        ` : ''}

        <div class="field">
          <label>YOUR ARGUMENT</label>
          <textarea name="body" maxlength="1600" required></textarea>
        </div>

        <button class="btn btn-gold form-submit" type="submit">
          Submit for review ↗
        </button>

      </form>
    `;

    $('#frontierContribution').addEventListener('submit', async e => {
      e.preventDefault();

      try {
        const result = await request('/submit', {
          method: 'POST',
          body: JSON.stringify(
            Object.fromEntries(new FormData(e.currentTarget))
          )
        });

        content.innerHTML = `
          <div class="notice">
            ${esc(result.message || 'Submitted for review.')}
          </div>
        `;

        await loadPublic();

      } catch (error) {
        notify(error.message, true);
      }
    });
  }

  // Administrator login.
  function renderAdminLogin(title, intro, content) {
    title.innerHTML = 'Administration <em>desk.</em>';
    intro.textContent =
      'Private administrator access. The key is kept only for this browser session.';

    content.innerHTML = `
      <form id="frontierAdminLogin">
        <div class="field">
          <label>ADMINISTRATOR KEY</label>
          <input name="key" type="password"
            required autocomplete="current-password">
        </div>

        <button class="btn btn-gold form-submit">
          Open dashboard ↗
        </button>
      </form>
    `;

    $('#frontierAdminLogin').addEventListener('submit', async e => {
      e.preventDefault();

      store.adminKey = new FormData(e.currentTarget).get('key');

      try {
        await renderAdminDashboard();
      } catch (error) {
        store.adminKey = '';
        notify(error.message, true);
      }
    });
  }

  // Clan proposal.
  function renderClanProposal(title, intro, content) {
    title.innerHTML = 'Propose a <em>clan.</em>';
    intro.textContent =
      'Suggest a new community. The administration team reviews every proposal.';

    content.innerHTML = `
      <form id="frontierClanProposal">

        <div class="field">
          <label>CLAN NAME</label>
          <input name="name" maxlength="50" required>
        </div>

        <div class="field">
          <label>TOPIC / INTEREST</label>
          <input name="topic" maxlength="80" required>
        </div>

        <div class="field">
          <label>DESCRIPTION</label>
          <textarea name="description" maxlength="600" required></textarea>
        </div>

        <button class="btn btn-gold form-submit">
          Send proposal ↗
        </button>

      </form>
    `;

    $('#frontierClanProposal').addEventListener('submit', async e => {
      e.preventDefault();

      try {
        const data = Object.fromEntries(new FormData(e.currentTarget));

        await request('/clans/propose', {
          method: 'POST',
          body: JSON.stringify(data)
        });

        content.innerHTML =
          '<div class="notice">Your clan proposal has been sent for review.</div>';

      } catch (error) {
        notify(error.message, true);
      }
    });
  }

  // Administrator dashboard.
  async function renderAdminDashboard() {
    const [
      applications,
      submissions,
      overview,
      clans,
      joins
    ] = await Promise.all([
      adminRequest('/applications', 'GET'),
      adminRequest('/submissions', 'GET'),
      adminRequest('/overview', 'GET').catch(() => ({})),
      adminRequest('/clans', 'GET').catch(() => []),
      adminRequest('/clan-requests', 'GET').catch(() => [])
    ]);
     const publicData = await request('/public');
const statementRows = publicData.statements || [];
const boardRows = publicData.board || [];

    const title = $('#modalTitle');
    const intro = $('#modalIntro');
    const content = $('#modalContent');

    title.innerHTML = 'Administrator <em>dashboard.</em>';
    intro.textContent =
      'Review applications, submissions, clans and membership requests.';

    const appRows = Array.isArray(applications)
      ? applications : applications.applications || [];

    const subRows = Array.isArray(submissions)
      ? submissions : submissions.submissions || [];

    const clanRows = Array.isArray(clans)
      ? clans : clans.clans || [];

    const joinRows = Array.isArray(joins)
      ? joins : joins.requests || [];

    const cards = (rows, type) => rows.length
      ? rows.map(item => {

        if (type === 'application') {
          return `
            <article class="admin-row">

              <div class="panel-top">
                <span class="tag">${esc(item.status || 'pending')}</span>
                <span class="tiny">
                  ${item.created_at
                    ? new Date(item.created_at).toLocaleDateString()
                    : ''}
                </span>
              </div>

              <h4>
                ${esc(item.display_name)} · ${esc(item.member_code)}
              </h4>

              <p>${esc(item.email)} · ${esc(item.age_band)}</p>
              <p>${esc(item.reason)}</p>

              <div class="admin-actions">
                <button class="btn btn-gold"
                  data-admin-action="review"
                  data-id="${Number(item.id)}"
                  data-value="approved">Approve</button>

                <button class="btn btn-outline"
                  data-admin-action="review"
                  data-id="${Number(item.id)}"
                  data-value="rejected">Reject</button>

                ${item.status === 'approved' ? `
                  <button class="btn btn-outline"
                    data-admin-action="review"
                    data-id="${Number(item.id)}"
                    data-value="suspended">Suspend</button>
                ` : ''}
              </div>

            </article>
          `;
        }

        if (type === 'submission') {
          return `
            <article class="admin-row">

              <div class="panel-top">
                <span class="tag">
                  ${esc(item.kind)} · ${esc(item.status)}
                </span>
              </div>

              <h4>${esc(item.title)}</h4>
              <p>${esc(item.display_name || 'Member')} · ${esc(item.member_code || '')}</p>
              <p>${esc(item.body)}</p>

              <div class="admin-actions">
                <button class="btn btn-gold"
                  data-admin-action="publish"
                  data-id="${Number(item.id)}"
                  data-value="published">Publish</button>

                <button class="btn btn-outline"
                  data-admin-action="publish"
                  data-id="${Number(item.id)}"
                  data-value="rejected">Reject</button>
              </div>

            </article>
          `;
        }

        if (type === 'clan') {
          return `
            <article class="admin-row">
              <h4>${esc(item.name)}</h4>
              <p>${esc(item.topic)} · ${esc(item.description)}</p>

              <div class="admin-actions">
                <button class="btn btn-gold"
                  data-admin-action="clan-review"
                  data-id="${Number(item.id)}"
                  data-value="approved">Approve</button>

                <button class="btn btn-outline"
                  data-admin-action="clan-review"
                  data-id="${Number(item.id)}"
                  data-value="rejected">Reject</button>
              </div>
            </article>
          `;
        }

        return `
          <article class="admin-row">
            <h4>${esc(item.clan_name || item.name || 'Clan request')}</h4>
            <p>${esc(item.display_name || item.member_code || '')}</p>

            <div class="admin-actions">
              <button class="btn btn-gold"
                data-admin-action="clan-join"
                data-id="${Number(item.id)}"
                data-value="approved">Approve</button>

              <button class="btn btn-outline"
                data-admin-action="clan-join"
                data-id="${Number(item.id)}"
                data-value="rejected">Reject</button>
            </div>
          </article>
        `;
      }).join('')
      : '<div class="empty-state">Nothing to review right now.</div>';

    content.innerHTML = `
      <div class="panel-top">
        <span class="tag">PRIVATE ADMIN AREA</span>
        <span class="tiny">
          ${esc(overview.totalMembers ?? '')} MEMBERS
        </span>
      </div>

      <h3>Membership applications</h3>
      <div id="adminApplications">${cards(appRows, 'application')}</div>

      <hr>
      <h3>Member submissions</h3>
      <div id="adminSubmissions">${cards(subRows, 'submission')}</div>

      <hr>
      <h3>Clan proposals</h3>
      <div id="adminClans">${cards(clanRows, 'clan')}</div>

      <hr>
      <h3>Clan join requests</h3>
      <div id="adminClanJoins">${cards(joinRows, 'join')}</div>

      <hr>
      <h3>Publish a poll</h3>
      <form id="adminPoll">
        <div class="field">
          <label>QUESTION</label>
          <input name="question" required>
        </div>
        <div class="field">
          <label>OPTIONS — ONE PER LINE</label>
          <textarea name="options" required></textarea>
        </div>
        <button class="btn btn-gold">Publish poll</button>
      </form>

      <hr>
      <h3>Publish a statement</h3>
      <form id="adminStatement">
        <div class="field">
          <label>TITLE</label>
          <input name="title" required>
        </div>
        <div class="field">
          <label>STATEMENT</label>
          <textarea name="body" required></textarea>
        </div>
        <div class="field">
          <label>CATEGORY</label>
          <select name="category">
            <option>Week</option>
            <option>Year</option>
            <option>All Time</option>
          </select>
        </div>
        <div class="field">
          <label>AUTHOR</label>
          <input name="author" value="F.R.O.N.T.I.E.R Editorial Desk">
        </div>
        <button class="btn btn-gold">Publish statement</button>
      </form>

      <hr>
      <h3>Add a board member</h3>
      <form id="adminBoard">
        <div class="field">
          <label>DISPLAY NAME</label>
          <input name="displayName" required>
        </div>
        <div class="field">
          <label>ROLE</label>
          <input name="role" required>
        </div>
        <div class="field">
          <label>DESCRIPTION</label>
          <textarea name="description"></textarea>
        </div>
        <button class="btn btn-gold">Add to board</button>
      </form>
    `;

    content.onclick = async e => {
      const button = e.target.closest('[data-admin-action]');
      if (!button) return;

      const id = Number(button.dataset.id);
      const value = button.dataset.value;

      try {
        if (button.dataset.adminAction === 'review') {
          await adminRequest('/review', 'POST', {
            id,
            decision: value
          });
        }

        if (button.dataset.adminAction === 'publish') {
          await adminRequest('/publish', 'POST', {
            submissionId: id,
            action: value
          });
        }

        if (button.dataset.adminAction === 'clan-review') {
          await adminRequest('/clan-review', 'POST', {
            id,
            decision: value
          });
        }

        if (button.dataset.adminAction === 'clan-join') {
          await adminRequest('/clan-join-review', 'POST', {
            id,
            decision: value
          });
        }

        notify('Administrator action completed.');
        await renderAdminDashboard();
        await loadPublic();

      } catch (error) {
        notify(error.message, true);
      }
    };

    $('#adminPoll').addEventListener('submit', async e => {
      e.preventDefault();

      const f = Object.fromEntries(new FormData(e.currentTarget));

      try {
        await adminRequest('/polls', 'POST', {
          question: f.question,
          options: f.options.split('\n')
            .map(x => x.trim())
            .filter(Boolean)
        });

        notify('Poll published.');
        e.target.reset();
        await loadPublic();

      } catch (error) {
        notify(error.message, true);
      }
    });

    
$('#adminStatement').addEventListener('submit', async e => {
  e.preventDefault();

  const form = e.currentTarget;

  // Stops repeated submissions while one is processing.
  if (form.dataset.submitting === 'true') return;

  form.dataset.submitting = 'true';

  const button =
    form.querySelector('button[type="submit"]') ||
    form.querySelector('button');

  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = 'Publishing...';

  const payload = Object.fromEntries(new FormData(form));

  // One unique key per intentional publish action.
  payload.requestId =
    window.crypto?.randomUUID?.() ||
    `statement-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  try {
    const result = await adminRequest(
      '/statements',
      'POST',
      payload
    );

    notify(result.message || 'Statement published.');

    if (!result.duplicate) {
      form.reset();
      await loadPublic();
    }

  } catch (error) {
    notify(error.message, true);

  } finally {
    form.dataset.submitting = 'false';
    button.disabled = false;
    button.textContent = originalText;
  }
});

    $('#adminBoard').addEventListener('submit', async e => {
      e.preventDefault();

      try {
        await adminRequest(
          '/board',
          'POST',
          Object.fromEntries(new FormData(e.currentTarget))
        );

        notify('Board member added.');
        e.currentTarget.reset();
        await loadPublic();

      } catch (error) {
        notify(error.message, true);
      }
    });
  }

  // Fetch public content.
  async function loadPublic() {
    try {
      store.data = await request('/public');
      renderPublicData();

    } catch (error) {
      console.warn(
        'F.R.O.N.T.I.E.R public data could not be loaded:',
        error.message
      );
    }

    await loadClans();
  }

  function renderPublicData() {
    const data = store.data;
    if (!data) return;

    const poll = data.polls?.[0];

    if (poll && $('#pollQuestion')) {
      $('#pollQuestion').textContent = poll.question;

      if ($('#pollCount')) {
        $('#pollCount').textContent =
          `POLL ${String(poll.id).padStart(3, '0')}`;
      }

      if ($('#pollTotal')) {
        $('#pollTotal').textContent =
          `${poll.total || 0} MEMBER VOTES`;
      }

      if ($('#pollOptions')) {
        $('#pollOptions').innerHTML = (poll.options || [])
          .map((option, index) => {
            const votes = poll.results?.[index] || 0;
            const percent = poll.total
              ? Math.round(votes / poll.total * 100)
              : 0;

            return `
              <button class="poll-option"
                data-vote-option="${index}"
                data-poll-id="${Number(poll.id)}">

                <span>${esc(option)}</span>
                <span class="percent">${percent}%</span>
                <i class="bar" style="width:${percent}%"></i>

              </button>
            `;
          }).join('');
      }
    }

    if ($('#forumTitle') && data.featured) {
      $('#forumTitle').textContent = data.featured.title;
    }

    if ($('#forumBody') && data.featured) {
      $('#forumBody').textContent = data.featured.body;
    }

    if ($('#debateList')) {
      $('#debateList').innerHTML = (data.debates || []).length
        ? data.debates.map(item => `
            <article class="debate-item">
              <span class="stance">
                ${esc(item.stance || 'COMMUNITY DEBATE')}
              </span>
              <h3>${esc(item.title)}</h3>
              <p>${esc(item.body)}</p>
            </article>
          `).join('')
        : '<div class="empty-state">No published debates yet.</div>';
    }

    if ($('#boardGrid')) {
      $('#boardGrid').innerHTML = (data.board || [])
        .map((item, index) => `
          <article class="board-card">
            <span class="board-initial">
              ${esc((item.display_name || 'F').charAt(0))}.
            </span>

            <div>
              <span class="tag">${esc(item.role || 'BOARD')}</span>
              <h3>${esc(item.display_name)}</h3>
              <p>${esc(item.description)}</p>
            </div>

            <span class="board-id">
              BOARD / ${String(index + 1).padStart(3, '0')}
            </span>
          </article>
        `).join('');
    }

    renderStatements();
  }

  // Clan data and 3D flip cards.
  async function loadClans() {
    try {
      const result = await request('/clans');

      store.clans = Array.isArray(result)
        ? result
        : result.clans || [];

      renderClans();

    } catch (error) {
      console.warn('Clan list unavailable:', error.message);
    }
  }

  function renderClans() {
    const target =
      $('#clanGrid') ||
      $('#clansGrid') ||
      $('[data-clan-grid]');

    if (!target) return;

    const clans = store.clans.filter(clan =>
      !clan.status ||
      clan.status === 'approved' ||
      clan.status === 'published'
    );

    if (!clans.length) {
      target.innerHTML =
        `<div class="empty-state">${tr('noClans')}</div>`;
      return;
    }

    target.innerHTML = clans.map(clan => {
      const id = Number(clan.id);

      const count = Number(
        clan.member_count ??
clan.members_count ??
clan.members ??
0
      );

      return `
        <article class="clan-card"
          data-clan-card
          tabindex="0"
          aria-label="${esc(clan.name)}. ${tr('flipHint')}">

          <div class="clan-card-inner">

            <div class="clan-face clan-front">

              <span class="clan-index">
                F.R.O.N.T.I.E.R / CLAN
              </span>

              <span class="clan-mark">✦</span>

              <h3>${esc(clan.name)}</h3>

              <p class="clan-topic">
                ${esc(clan.topic || 'Community')}
              </p>

              <div class="clan-card-bottom">
                <span>${count} MEMBERS</span>
                <span>${tr('flipHint')} ↻</span>
              </div>

            </div>

            <div class="clan-face clan-back">

              <span class="clan-index">THE COLLECTIVE</span>

              <h3>${esc(clan.name)}</h3>

              <p>
                ${esc(
                  clan.description ||
                  'A place for thoughtful discussion and shared interests.'
                )}
              </p>

              <div class="clan-card-bottom">
                <span>${count} MEMBERS</span>

                <button type="button"
                  class="btn btn-gold clan-join"
                  data-clan-join="${id}">
                  ${tr('requestJoin')} ↗
                </button>
              </div>

            </div>

          </div>
        </article>
      `;
    }).join('');

    // Click to flip. Clicking the join button does not flip the card.
    target.onclick = async e => {
      const join = e.target.closest('[data-clan-join]');

      if (join) {
        e.stopPropagation();
        await requestClanJoin(Number(join.dataset.clanJoin));
        return;
      }

      const card = e.target.closest('[data-clan-card]');

      if (card) {
        card.classList.toggle('is-flipped');
      }
    };

    // Keyboard accessibility.
    target.onkeydown = e => {
      if (
        (e.key === 'Enter' || e.key === ' ') &&
        e.target.matches('[data-clan-card]')
      ) {
        e.preventDefault();
        e.target.classList.toggle('is-flipped');
      }
    };
  }

  async function requestClanJoin(clanId) {
    if (!store.token) {
      notify('Sign in with an approved membership account to request to join.');
      openModal('login');
      return;
    }

    try {
      const result = await request('/clans/join', {
        method: 'POST',
        body: JSON.stringify({ clanId })
      });

      notify(result.message || 'Your join request has been sent.');

    } catch (error) {
      notify(error.message, true);
    }
  }

  // Archive filters.
  function renderStatements() {
    const target = $('#statementGrid');

    if (!target || !store.data) return;

    const statements = (store.data.statements || []).filter(item =>
      store.archiveCategory === 'All Time' ||
      item.category === store.archiveCategory
    );

    target.innerHTML = statements.length
      ? statements.map(item => `
          <article class="statement-card">

            <span class="tag">
              ${esc(item.category || 'ARCHIVE')}
            </span>

            <p>${esc(item.body)}</p>

            <span class="statement-by">
              — ${esc(item.author || 'F.R.O.N.T.I.E.R')}
            </span>

          </article>
        `).join('')
      : '<div class="empty-state">No statements in this category yet.</div>';
  }

  // Member portal and sign-out.
  function renderMemberControls() {
    $$('[data-open="login"], [data-member-action="login"]')
      .forEach(button => {
        button.textContent = store.member
          ? 'My membership'
          : tr('signIn');

        button.onclick = store.member
          ? showMemberPortal
          : () => openModal('login');
      });
  }

  async function showMemberPortal() {
    openModal('login');

    const title = $('#modalTitle');
    const intro = $('#modalIntro');
    const content = $('#modalContent');

    title.innerHTML = 'Member <em>portal.</em>';
    intro.textContent = 'Your membership details.';

    try {
      const member = await request('/me');

      content.innerHTML = `
        <div class="member-summary">

          <span class="eyebrow">OFFICIAL MEMBERSHIP ID</span>

          <div class="member-code">
            ${esc(member.member_code)}
          </div>

          <h3>${esc(member.display_name)}</h3>

          <p class="tiny">
            ${esc(member.email)} · ${esc(member.status)}
          </p>

        </div>

        <button class="btn btn-outline" id="frontierLogout">
          Sign out
        </button>
      `;

      $('#frontierLogout').onclick = () => {
        store.token = '';
        store.member = null;

        localStorage.removeItem('frontier_token');
        localStorage.removeItem('frontier_member');

        closeModal();
        renderMemberControls();
        notify('Signed out.');
      };

    } catch (error) {
      notify(error.message, true);
    }
  }

  // Motion styles, including the 3D clan card animation.
  function addMotionStyles() {
    if ($('#frontier-motion-styles')) return;

    const style = document.createElement('style');
    style.id = 'frontier-motion-styles';

    style.textContent = `
      .clan-card {
        position: relative;
        min-height: 310px;
        perspective: 1200px;
        cursor: pointer;
        outline: none;
      }

      .clan-card:focus-visible {
        outline: 2px solid #c8a96b;
        outline-offset: 5px;
        border-radius: 4px;
      }

      .clan-card-inner {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 310px;
        transform-style: preserve-3d;
        transition: transform .85s cubic-bezier(.2,.75,.2,1);
      }

      /* Desktop hover flip and click flip. */
      .clan-card:hover .clan-card-inner,
      .clan-card.is-flipped .clan-card-inner {
        transform: rotateY(180deg);
      }

      .clan-face {
        position: absolute;
        inset: 0;
        min-height: 310px;
        padding: 27px;
        display: flex;
        flex-direction: column;
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
        overflow: hidden;

        border: 1px solid rgba(190,158,99,.34);
        border-radius: 3px;

        background:
          radial-gradient(
            circle at 85% 12%,
            rgba(190,158,99,.12),
            transparent 36%
          ),
          linear-gradient(145deg,#17191b,#0b0d10 75%);

        box-shadow: 0 18px 50px rgba(0,0,0,.25);
      }

      .clan-face:after {
        content: "";
        position: absolute;
        inset: 9px;
        border: 1px solid rgba(190,158,99,.12);
        pointer-events: none;
      }

      .clan-back {
        transform: rotateY(180deg);

        background:
          radial-gradient(
            circle at 10% 90%,
            rgba(190,158,99,.12),
            transparent 38%
          ),
          linear-gradient(145deg,#202124,#0b0d10 80%);
      }

      .clan-index {
        font: 10px/1.4 var(--mono,monospace);
        letter-spacing: .18em;
        color: #bda16b;
        text-transform: uppercase;
      }

      .clan-mark {
        font-size: 34px;
        color: #bda16b;
        margin: 28px 0 12px;
      }

      .clan-face h3 {
        font-family: var(--serif,Georgia,serif);
        font-size: clamp(24px,3vw,34px);
        font-weight: 400;
        color: #eee9df;
        margin: 0 0 10px;
      }

      .clan-topic {
        color: #b6b0a4;
      }

      .clan-back > p {
        color: #c4c0b8;
        line-height: 1.7;
        margin: 12px 0;
        overflow: auto;
      }

      .clan-card-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: auto;
        padding-top: 20px;
        border-top: 1px solid rgba(190,158,99,.2);
        font: 10px var(--mono,monospace);
        letter-spacing: .12em;
        color: #bda16b;
      }

      .clan-join {
        position: relative;
        z-index: 2;
        white-space: nowrap;
      }

      .magnetic {
        will-change: transform;
        transition: transform .2s ease;
      }

      .revealed {
        animation: frontierReveal .75s both;
      }

      @keyframes frontierReveal {
        from {
          opacity: 0;
          transform: translateY(22px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .nav-link {
        transition: color .25s ease, opacity .25s ease;
      }

      .nav-link:hover {
        color: #d0b477;
      }

      .btn, .poll-option {
        transition:
          transform .25s ease,
          border-color .25s ease,
          background .25s ease,
          box-shadow .25s ease;
      }

      .btn:hover {
        transform: translateY(-2px);
        box-shadow: 0 10px 24px rgba(0,0,0,.22);
      }

      /* Phones use tap-to-flip rather than hover. */
      @media (hover:none) {
        .clan-card:hover .clan-card-inner {
          transform: none;
        }

        .clan-card.is-flipped .clan-card-inner {
          transform: rotateY(180deg);
        }
      }

      @media (prefers-reduced-motion:reduce) {
        .clan-card-inner, .btn, .nav-link {
          transition: none !important;
        }

        .revealed {
          animation: none !important;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // Navigation, interactions and animations.
  function setupInteractions() {
    const modalContent = $('#modalContent');

    if (modalContent) {
      modalContent.addEventListener('click', e => {
        const switcher = e.target.closest('[data-switch]');
        if (switcher) openModal(switcher.dataset.switch);
      });
    }

    $$('[data-open]').forEach(button => {
      button.addEventListener('click', () => {
        openModal(button.dataset.open, button.dataset.kind);
      });
    });

    $$('[data-scroll]').forEach(button => {
      button.addEventListener('click', () => {
        document.getElementById(button.dataset.scroll)
          ?.scrollIntoView({ behavior: 'smooth' });
      });
    });

    if ($('#modalClose')) {
      $('#modalClose').addEventListener('click', closeModal);
    }

    if ($('#modalBackdrop')) {
      $('#modalBackdrop').addEventListener('click', e => {
        if (e.target.id === 'modalBackdrop') closeModal();
      });
    }

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeModal();
    });

    // Archive category buttons.
    $$('.archive-tab').forEach(button => {
      button.addEventListener('click', () => {
        $$('.archive-tab').forEach(tab => {
          tab.classList.remove('active');
        });

        button.classList.add('active');

        store.archiveCategory =
          button.dataset.category || 'All Time';

        renderStatements();
      });
    });

    // Mobile navigation.
    if ($('#menuToggle')) {
      $('#menuToggle').addEventListener('click', () => {
        $('#nav')?.classList.toggle('open');
      });
    }

    $$('.nav-link').forEach(link => {
      link.addEventListener('click', () => {
        $('#nav')?.classList.remove('open');
      });
    });

    // Back to top.
    if ($('#backTop')) {
      $('#backTop').addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    window.addEventListener('scroll', () => {
      $('#backTop')?.classList.toggle('show', window.scrollY > 500);
    }, { passive: true });

    // Poll voting.
    const pollArea = $('#pollOptions');

    if (pollArea) {
      pollArea.addEventListener('click', async e => {
        const button = e.target.closest('[data-vote-option]');
        if (!button) return;

        if (!store.token) {
          notify('Approved membership is required to vote.');
          openModal('login');
          return;
        }

        try {
          await request('/vote', {
            method: 'POST',
            body: JSON.stringify({
              pollId: Number(button.dataset.pollId),
              optionIndex: Number(button.dataset.voteOption)
            })
          });

          notify('Your vote has been recorded.');
          await loadPublic();

        } catch (error) {
          notify(error.message, true);
        }
      });
    }

    // Magnetic hover effect.
    $$('.magnetic').forEach(element => {
      element.addEventListener('pointermove', e => {
        if (matchMedia('(hover: none)').matches) return;

        const rect = element.getBoundingClientRect();

        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;

        element.style.transform =
          `translate(${x * .12}px,${y * .16}px)`;
      });

      element.addEventListener('pointerleave', () => {
        element.style.transform = '';
      });
    });

    // Scroll reveal animation.
    const revealObserver =
      'IntersectionObserver' in window
        ? new IntersectionObserver(entries => {
            entries.forEach(entry => {
              if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
                revealObserver.unobserve(entry.target);
              }
            });
          }, { threshold: .12 })
        : null;

    if (revealObserver) {
      $$('.acronym-card,.panel,.board-card,.statement-card,.forum-feature,.clan-card')
        .forEach(el => revealObserver.observe(el));
    }
  }

  // Initialise the shared application.
  function boot() {
    addMotionStyles();
    setupLanguage();
    setupInteractions();
    renderMemberControls();

    const page =
      document.body.dataset.page ||
      document.documentElement.dataset.page ||
      'home';

    document.documentElement.dataset.frontierPage = page;

    loadPublic();

    document.dispatchEvent(
      new CustomEvent('frontier:ready', {
        detail: {
          page,
          member: store.member
        }
      })
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  // Public interface for page-specific scripts.
  window.FRONTIER = Object.freeze({
    openModal,
    closeModal,
    loadPublic,
    loadClans,
    request,
    notify,
    get member() { return store.member; },
    get language() { return store.language; }
  });

})();
