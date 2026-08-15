// CCCD OCR Extension - Popup Scripts

document.addEventListener('DOMContentLoaded', () => {
  const apiKeyInput = document.getElementById('api-key');
  const btnToggleKey = document.getElementById('btn-toggle-key');
  const defaultRoomInput = document.getElementById('default-room');
  const defaultDaysInput = document.getElementById('default-days');
  const defaultReasonSelect = document.getElementById('default-reason');
  const btnSave = document.getElementById('btn-save');
  
  const statusIndicator = document.getElementById('status-indicator');
  const statusText = document.getElementById('status-text');

  // Load existing configuration from chrome.storage
  chrome.storage.local.get([
    'geminiApiKey',
    'defaultRoomNum',
    'defaultStayDays',
    'defaultStayReason'
  ], (res) => {
    if (res.geminiApiKey) {
      apiKeyInput.value = res.geminiApiKey;
      updateStatus(true);
    } else {
      updateStatus(false);
    }

    if (res.defaultRoomNum) {
      defaultRoomInput.value = res.defaultRoomNum;
    }
    if (res.defaultStayDays) {
      defaultDaysInput.value = res.defaultStayDays;
    }
    if (res.defaultStayReason) {
      defaultReasonSelect.value = res.defaultStayReason;
    }
  });

  // Toggle Password Visibility
  btnToggleKey.addEventListener('click', () => {
    if (apiKeyInput.type === 'password') {
      apiKeyInput.type = 'text';
      btnToggleKey.textContent = 'Ẩn';
    } else {
      apiKeyInput.type = 'password';
      btnToggleKey.textContent = 'Hiện';
    }
  });

  // Save Configuration
  btnSave.addEventListener('click', () => {
    const apiKey = apiKeyInput.value.trim();
    const defaultRoom = defaultRoomInput.value.trim();
    const defaultDays = parseInt(defaultDaysInput.value) || 1;
    const defaultReason = defaultReasonSelect.value;

    chrome.storage.local.set({
      geminiApiKey: apiKey,
      defaultRoomNum: defaultRoom,
      defaultStayDays: defaultDays,
      defaultStayReason: defaultReason
    }, () => {
      // Update UI Status
      if (apiKey) {
        updateStatus(true);
      } else {
        updateStatus(false);
      }

      // Flash button success
      const originalText = btnSave.textContent;
      btnSave.textContent = 'Đã Lưu!';
      btnSave.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
      btnSave.disabled = true;

      setTimeout(() => {
        btnSave.textContent = originalText;
        btnSave.style.background = '';
        btnSave.disabled = false;
        // Optionally close popup
        window.close();
      }, 1000);
    });
  });

  // Status updates helper
  function updateStatus(isConfigured) {
    if (isConfigured) {
      statusIndicator.className = 'status-indicator configured';
      statusText.textContent = 'Đã kết nối & Cấu hình API';
      statusText.style.color = '#34d399';
    } else {
      statusIndicator.className = 'status-indicator missing';
      statusText.textContent = 'Chưa cấu hình API Key';
      statusText.style.color = '#fbbf24';
    }
  }
});
