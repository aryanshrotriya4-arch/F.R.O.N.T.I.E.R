
/* F.R.O.N.T.I.E.R — Debate Now
   Requires app.js to load first. */

(() => {
  'use strict';

  const F = window.FRONTIER;

  if (!F) {
    console.error('F.R.O.N.T.I.E.R app.js must load before debate-chat.js.');
    return;
  }

  const $ = selector => document.querySelector(selector);

  const roomGrid = $('#debateRoomGrid');
  const chatPanel = $('#debateChatPanel');

  if (!roomGrid || !chatPanel) return;

  let rooms = [];
  let activeRoomId = null;
  let refreshTimer = null;
  let sending = false;

  const escapeHTML = value =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));

  function requireMember() {
    if (!F.member) {
      F.notify('Sign in with an approved membership to enter a debate room.');
      F.openModal('login');
      return false;
    }

    return true;
  }

  function formatTime(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    return date.toLocaleString([], {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  }

  async function loadRooms() {
    roomGrid.innerHTML =
      '<div class="empty-state">Loading debate rooms...</div>';

    try {
      const result = await F.request('/debate-rooms');

      rooms = Array.isArray(result) ? result : [];

      if (!rooms.length) {
        roomGrid.innerHTML =
          '<div class="empty-state">No debate rooms are currently available.</div>';
        return;
      }

      roomGrid.innerHTML = rooms.map(room => `
        <article class="debate-room-card">

          <span class="eyebrow">DISCUSSION ROOM</span>

          <h3>${escapeHTML(room.title)}</h3>

          <p>${escapeHTML(room.description)}</p>

          <div class="debate-room-footer">
            <span>
              ${Number(room.message_count || 0)} messages
            </span>

            <button
              type="button"
              class="btn btn-gold"
              data-enter-room="${Number(room.id)}">
              Debate now ↗
            </button>
          </div>

        </article>
      `).join('');

    } catch (error) {
      roomGrid.innerHTML =
        '<div class="empty-state">Could not load debate rooms. Please refresh the page.</div>';

      console.error(error);
    }
  }

  async function enterRoom(roomId) {
    if (!requireMember()) return;

    const room = rooms.find(item => Number(item.id) === Number(roomId));

    if (!room) {
      F.notify('That debate room could not be found.', true);
      return;
    }

    activeRoomId = Number(roomId);

    $('#debateRoomTitle').textContent = room.title;
    $('#debateRoomDescription').textContent = room.description;

    roomGrid.hidden = true;
    chatPanel.hidden = false;

    clearInterval(refreshTimer);

    await refreshMessages(true);

    refreshTimer = setInterval(() => {
      refreshMessages(false);
    }, 4000);

    chatPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function refreshMessages(forceScroll) {
    if (!activeRoomId) return;

    const container = $('#debateMessages');

    try {
      const messages = await F.request(
        `/debate-rooms/${activeRoomId}/messages`
      );

      const nearBottom =
        container.scrollHeight -
        container.scrollTop -
        container.clientHeight < 100;

      const markup = messages.length
        ? messages.map(message => `
            <article class="debate-message">

              <div class="debate-message-head">

                <strong>
                  ${escapeHTML(message.display_name)}
                </strong>

                <time>
                  ${escapeHTML(formatTime(message.created_at))}
                </time>

              </div>

              <p>${escapeHTML(message.body)}</p>

              ${!message.is_mine ? `
                <div class="debate-message-report">

                  <select
                    data-report-reason
                    aria-label="Report reason">
                    <option value="">Report reason</option>
                    <option value="harassment">Harassment</option>
                    <option value="spam">Spam</option>
                    <option value="personal_info">Personal information</option>
                    <option value="other">Other</option>
                  </select>

                  <button
                    type="button"
                    class="debate-report-button"
                    data-report-message="${Number(message.id)}">
                    Report
                  </button>

                </div>
              ` : ''}

            </article>
          `).join('')
        : '<div class="empty-state">No messages yet. Start the discussion respectfully.</div>';

      if (container.innerHTML !== markup) {
        container.innerHTML = markup;
      }

      if (forceScroll || nearBottom) {
        container.scrollTop = container.scrollHeight;
      }

    } catch (error) {
      console.error('Debate message refresh failed:', error);
    }
  }

  function leaveRoom() {
    clearInterval(refreshTimer);
    refreshTimer = null;

    activeRoomId = null;

    chatPanel.hidden = true;
    roomGrid.hidden = false;
  }

  // Room entry and message reporting.
  document.addEventListener('click', async event => {

    const enterButton = event.target.closest('[data-enter-room]');

    if (enterButton) {
      await enterRoom(Number(enterButton.dataset.enterRoom));
      return;
    }

    const caseButton = event.target.closest('[data-case-room]');

    if (caseButton) {
      const wantedTitle = caseButton.dataset.caseRoom;

      const room = rooms.find(item => item.title === wantedTitle);

      if (!room) {
        F.notify('The discussion room for this case is not available.', true);
        return;
      }

      await enterRoom(room.id);
      return;
    }

    if (event.target.closest('#backToDebateRooms')) {
      leaveRoom();
      return;
    }

    const reportButton = event.target.closest('[data-report-message]');

    if (reportButton) {
      if (!requireMember()) return;

      const messageCard = reportButton.closest('.debate-message');
      const reason = messageCard.querySelector('[data-report-reason]').value;

      if (!reason) {
        F.notify('Please choose a report reason.');
        return;
      }

      reportButton.disabled = true;

      try {
        const messageId = Number(reportButton.dataset.reportMessage);

        const result = await F.request(
          `/debate-messages/${messageId}/report`,
          {
            method: 'POST',
            body: JSON.stringify({ reason })
          }
        );

        F.notify(result.message || 'Report submitted.');

        messageCard.querySelector('[data-report-reason]').disabled = true;
        reportButton.textContent = 'Reported';

      } catch (error) {
        F.notify(error.message, true);
        reportButton.disabled = false;
      }
    }

  });

  // Send a message.
  const messageForm = $('#debateMessageForm');

  if (messageForm) {
    messageForm.addEventListener('submit', async event => {
      event.preventDefault();

      if (sending || !activeRoomId) return;
      if (!requireMember()) return;

      const input = $('#debateMessageInput');
      const button = messageForm.querySelector('button[type="submit"]');
      const body = input.value.trim();

      if (!body) {
        F.notify('Write a message first.');
        return;
      }

      sending = true;
      button.disabled = true;
      button.textContent = 'Sending...';

      try {
        await F.request(
          `/debate-rooms/${activeRoomId}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({ body })
          }
        );

        input.value = '';
        updateCounter();

        await refreshMessages(true);

      } catch (error) {
        F.notify(error.message, true);

      } finally {
        sending = false;
        button.disabled = false;
        button.textContent = 'Send message ↗';
        input.focus();
      }
    });
  }

  function updateCounter() {
    const input = $('#debateMessageInput');
    const counter = $('#debateCharCount');

    if (input && counter) {
      counter.textContent = `${input.value.length} / 700`;
    }
  }

  $('#debateMessageInput')?.addEventListener('input', updateCounter);

  loadRooms();

})();
