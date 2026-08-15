// CCCD OCR & Auto-Fill Cổng Lưu Trú - Content Script

(function() {
  // Guard clause to prevent double injection
  if (document.getElementById('cccd-ocr-panel')) {
    return;
  }

  // State Variables
  let cccdData = null;
  let currentTab = 'vn'; // 'vn' for Vietnamese (CCCD), 'foreign' for Foreign (Passport)
  let queue = []; // Array of queue items: { id, name, base64, mimeType, status, data, error, submitted }
  let currentQueueIndex = -1; // Index of the currently loaded queue item in preview panel
  let isBatchRunning = false;
  let cachedWorkbookData = null;
  let saveCurrentInputsToQueueFn = null;

  // Icons SVG definitions
  const ICONS = {
    scan: `<svg viewBox="0 0 24 24"><path d="M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zm-6 .67l2.59-2.58L17 11.5l-5 5-5-5 1.41-1.41L11 12.67V3h2v9.67z"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
    close: `<svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>`,
    upload: `<svg viewBox="0 0 24 24"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM14 13v4h-4v-4H7l5-5 5 5h-3z"/></svg>`,
    info: `<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>`,
    back: `<svg viewBox="0 0 24 24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>`
  };

  // 1. Create and inject panel HTML
  function initUI() {
    const badge = document.createElement('div');
    badge.id = 'cccd-ocr-badge';
    badge.innerHTML = ICONS.scan;
    badge.title = 'Mở bảng khai báo CCCD';
    document.body.appendChild(badge);

    const panel = document.createElement('div');
    panel.id = 'cccd-ocr-panel';
    panel.className = 'collapsed'; // Initially hidden
    
    panel.innerHTML = `
      <div class="cccd-card">
        <!-- Header -->
        <div class="cccd-header">
          <div class="cccd-title">
            ${ICONS.scan} CCCD & Hộ chiếu Auto-Fill
          </div>
          <div class="cccd-header-actions">
            <button class="cccd-icon-btn" id="cccd-btn-settings" title="Cấu hình API Key">
              ${ICONS.settings}
            </button>
            <button class="cccd-icon-btn" id="cccd-btn-close" title="Thu gọn panel">
              ${ICONS.close}
            </button>
          </div>
        </div>

        <!-- Scrollable Body -->
        <div class="cccd-body">
          
          <!-- Category Tabs -->
          <div class="cccd-tabs">
            <div class="cccd-tab active" id="cccd-tab-vn" data-tab="vn">Khách Việt Nam (CCCD)</div>
            <div class="cccd-tab" id="cccd-tab-foreign" data-tab="foreign">Khách Nước Ngoài (Passport)</div>
          </div>
          
          <!-- Drop & Paste Zone -->
          <div class="cccd-section-title">1. Tải ảnh CCCD hoặc Hộ chiếu</div>
          <div class="cccd-upload-zone" id="cccd-drop-zone">
            <input type="file" id="cccd-file-input" accept="image/*" multiple style="display: none;">
            <div class="cccd-upload-icon">${ICONS.upload}</div>
            <div class="cccd-upload-text">Kéo thả ảnh hoặc click để chọn</div>
            <div class="cccd-upload-subtext">Hỗ trợ dán trực tiếp (Ctrl + V) từ Clipboard</div>
            
            <div class="cccd-preview-container" id="cccd-preview-container" style="display: none;">
              <div class="cccd-preview-remove" id="cccd-preview-remove" title="Xóa ảnh">&times;</div>
              <img class="cccd-preview-img" id="cccd-preview-img" src="">
            </div>
          </div>

          <!-- Loading state -->
          <div class="cccd-ocr-loader" id="cccd-loader" style="display: none;">
            <div class="cccd-spinner"></div>
            <div class="cccd-loader-text">Đang nhận diện dữ liệu...</div>
            <div class="cccd-loader-subtext">Quá trình này mất khoảng 2-4 giây</div>
          </div>

          <!-- Queue List Section -->
          <div class="cccd-queue-section" id="cccd-queue-section" style="display: none;">
            <div class="cccd-section-title">
              <span>Hàng đợi xử lý</span>
              <span class="cccd-queue-count" id="cccd-queue-count">0/0</span>
              <button class="cccd-queue-clear-btn" id="cccd-queue-clear" title="Xóa tất cả">Xóa tất cả</button>
            </div>
            <div class="cccd-queue-list" id="cccd-queue-list"></div>
            
            <div class="cccd-queue-navigator" id="cccd-queue-navigator" style="display: none;">
              <button class="cccd-nav-btn" id="cccd-nav-prev" disabled>&larr; Trước</button>
              <span class="cccd-nav-info" id="cccd-nav-info">0 / 0</span>
              <button class="cccd-nav-btn" id="cccd-nav-next" disabled>Sau &rarr;</button>
            </div>
          </div>

          <!-- Guest Settings -->
          <div class="cccd-section-title">2. Thông tin Lưu trú</div>
          <div class="cccd-row">
            <div class="cccd-col">
              <div class="cccd-form-group">
                <label class="cccd-label">Số phòng</label>
                <input type="text" class="cccd-input" id="cccd-room-num" placeholder="ví dụ: 301, 102">
              </div>
            </div>
            <div class="cccd-col">
              <div class="cccd-form-group">
                <label class="cccd-label">Số ngày ở dự kiến</label>
                <input type="number" class="cccd-input" id="cccd-stay-days" min="1" value="1">
              </div>
            </div>
          </div>
          <div class="cccd-row">
            <div class="cccd-col">
              <div class="cccd-form-group">
                <label class="cccd-label">Ngày đến</label>
                <input type="date" class="cccd-input" id="cccd-checkin-date">
              </div>
            </div>
            <div class="cccd-col">
              <div class="cccd-form-group">
                <label class="cccd-label">Lý do lưu trú</label>
                <select class="cccd-select" id="cccd-stay-reason">
                  <option value="Du lịch">Du lịch</option>
                  <option value="Thăm thân">Thăm thân</option>
                  <option value="Công tác">Công tác</option>
                  <option value="Học tập">Học tập</option>
                  <option value="Khác">Khác</option>
                </select>
              </div>
            </div>
          </div>

          <!-- Extracted OCR Results -->
          <div class="cccd-section-title" id="cccd-section-title-ocr">3. Kết quả trích xuất thông tin</div>
          <div class="cccd-form-group">
            <label class="cccd-label" id="cccd-label-id">Số định danh / Hộ chiếu</label>
            <input type="text" class="cccd-input" id="cccd-val-id" placeholder="Chưa có dữ liệu">
          </div>
          <div class="cccd-form-group">
            <label class="cccd-label">Họ và tên</label>
            <input type="text" class="cccd-input" id="cccd-val-name" placeholder="Chưa có dữ liệu">
          </div>
          <div class="cccd-form-group" id="cccd-group-nationality" style="display: none;">
            <label class="cccd-label">Quốc tịch</label>
            <select class="cccd-select" id="cccd-val-nationality">
              <option value="VNM">VNM - Viet Nam</option>
            </select>
          </div>
          <div class="cccd-row">
            <div class="cccd-col">
              <div class="cccd-form-group">
                <label class="cccd-label">Ngày sinh</label>
                <input type="text" class="cccd-input" id="cccd-val-dob" placeholder="DD/MM/YYYY">
              </div>
            </div>
            <div class="cccd-col">
              <div class="cccd-form-group">
                <label class="cccd-label">Giới tính</label>
                <select class="cccd-select" id="cccd-val-gender">
                  <option value="">Chọn</option>
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                </select>
              </div>
            </div>
          </div>
          <div class="cccd-form-group">
            <label class="cccd-label">Số điện thoại khách</label>
            <input type="text" class="cccd-input" id="cccd-val-phone" placeholder="Không bắt buộc">
          </div>
          
          <!-- parsed address wrapper -->
          <div id="cccd-address-fields-wrapper">
            <div class="cccd-form-group">
              <label class="cccd-label">Tỉnh / Thành phố thường trú</label>
              <input type="text" class="cccd-input" id="cccd-val-province" placeholder="Tên tỉnh/thành">
            </div>
            <div class="cccd-form-group">
              <label class="cccd-label">Quận / Huyện</label>
              <input type="text" class="cccd-input" id="cccd-val-district" placeholder="Tên quận/huyện">
            </div>
            <div class="cccd-form-group">
              <label class="cccd-label">Phường / Xã / Thị trấn</label>
              <input type="text" class="cccd-input" id="cccd-val-ward" placeholder="Tên xã/phường">
            </div>
            <div class="cccd-form-group">
              <label class="cccd-label">Số nhà, đường, thôn xóm</label>
              <input type="text" class="cccd-input" id="cccd-val-street" placeholder="Địa chỉ chi tiết">
            </div>
          </div>

        </div>

        <!-- Export Section -->
        <div class="cccd-export-section">
          <button class="cccd-btn cccd-btn-outline" id="cccd-btn-export-excel" style="flex: 1; border-color: #10b981 !important; color: #10b981 !important;" title="Xuất danh sách khách Việt Nam ra file Excel (.xlsx)">
            Xuất Excel (VN)
          </button>
          <button class="cccd-btn cccd-btn-outline" id="cccd-btn-export-xml" style="flex: 1; border-color: #a855f7 !important; color: #a855f7 !important;" title="Xuất danh sách khách nước ngoài ra file XML (.xml)">
            Xuất XML (Nước Ngoài)
          </button>
        </div>

        <!-- Action Footer -->
        <div class="cccd-footer">
          <button class="cccd-btn" id="cccd-btn-autofill" disabled>
            Điền Form
          </button>
          <button class="cccd-btn cccd-btn-secondary" id="cccd-btn-autofill-submit" disabled>
            Điền & Gửi
          </button>
          <button class="cccd-btn cccd-btn-batch" id="cccd-btn-autofill-batch" style="display: none;" disabled>
            Khai báo Hàng loạt
          </button>
        </div>

        <!-- Settings Drawer (Inside Card) -->
        <div class="cccd-settings-overlay" id="cccd-settings">
          <div class="cccd-settings-header">
            <div class="cccd-settings-title">Cấu hình API Key</div>
            <button class="cccd-icon-btn" id="cccd-settings-back">
              ${ICONS.back}
            </button>
          </div>
          <div class="cccd-body" style="padding: 0;">
            <div class="cccd-info-banner">
              ${ICONS.info}
              <div>
                Để sử dụng tính năng OCR trích xuất CCCD, bạn cần cung cấp <strong>Gemini API Key</strong>.<br>
                Khóa này hoàn toàn được lưu cục bộ trên trình duyệt của bạn và gọi trực tiếp tới Google API để bảo mật.
              </div>
            </div>
            <div class="cccd-form-group">
              <label class="cccd-label">Gemini API Key</label>
              <input type="password" class="cccd-input" id="cccd-api-key" placeholder="Nhập AIzaSy...">
            </div>
            <p style="font-size: 11px; color: var(--cccd-text-muted); line-height: 1.4;">
              * Đăng ký khóa API miễn phí từ <a href="https://aistudio.google.com/" target="_blank" style="color: var(--cccd-primary); text-decoration: underline;">Google AI Studio</a>.
            </p>
          </div>
          <div style="margin-top: auto; padding-top: 15px;">
            <button class="cccd-btn" style="width:100%" id="cccd-btn-save-settings">Lưu cấu hình</button>
          </div>
        </div>

      </div>
    `;

    document.body.appendChild(panel);

    // Create and append toggle handle
    const toggleHandle = document.createElement('div');
    toggleHandle.id = 'cccd-ocr-panel-toggle';
    toggleHandle.innerHTML = '&#10094;'; // Starts as '<' since collapsed
    toggleHandle.title = 'Mở rộng';
    panel.appendChild(toggleHandle);

    // Initialize check-in date input to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('cccd-checkin-date').value = today;

    // Load saved settings & restore queue
    chrome.storage.local.get(['geminiApiKey', 'defaultRoomNum', 'defaultStayDays', 'defaultStayReason', 'cccdQueue', 'cccdQueueIndex', 'cccdBatchRunning'], (res) => {
      if (res.geminiApiKey) {
        document.getElementById('cccd-api-key').value = res.geminiApiKey;
      }
      if (res.defaultRoomNum) {
        document.getElementById('cccd-room-num').value = res.defaultRoomNum;
      }
      if (res.defaultStayDays) {
        document.getElementById('cccd-stay-days').value = res.defaultStayDays;
      }
      if (res.defaultStayReason) {
        document.getElementById('cccd-stay-reason').value = res.defaultStayReason;
      }
      
      if (res.cccdQueue && res.cccdQueue.length > 0) {
        queue = res.cccdQueue.map(item => ({
          ...item,
          file: null,
          base64: null
        }));
        currentQueueIndex = res.cccdQueueIndex !== undefined ? res.cccdQueueIndex : -1;
        renderQueueUI();
        
        if (res.cccdBatchRunning) {
          isBatchRunning = true;
          showFloatingNotification('Đang tiếp tục tự động khai báo hàng loạt...', 'success');
          setTimeout(() => {
            runNextBatchStep();
          }, 2500);
        } else {
          if (currentQueueIndex >= 0 && currentQueueIndex < queue.length) {
            selectQueueItem(currentQueueIndex);
          }
        }
      }
    });

    setupEventListeners();
  }

  // 2. Set up event listeners for the panel
  function setupEventListeners() {
    const badge = document.getElementById('cccd-ocr-badge');
    const panel = document.getElementById('cccd-ocr-panel');
    const btnClose = document.getElementById('cccd-btn-close');
    const btnSettings = document.getElementById('cccd-btn-settings');
    const settingsOverlay = document.getElementById('cccd-settings');
    const settingsBack = document.getElementById('cccd-settings-back');
    const btnSaveSettings = document.getElementById('cccd-btn-save-settings');
    const dropZone = document.getElementById('cccd-drop-zone');
    const fileInput = document.getElementById('cccd-file-input');
    const previewContainer = document.getElementById('cccd-preview-container');
    const previewImg = document.getElementById('cccd-preview-img');
    const btnRemovePreview = document.getElementById('cccd-preview-remove');
    const btnAutofill = document.getElementById('cccd-btn-autofill');
    const btnAutofillSubmit = document.getElementById('cccd-btn-autofill-submit');
    const toggleHandle = document.getElementById('cccd-ocr-panel-toggle');

    function openPanel() {
      panel.classList.remove('collapsed');
      if (toggleHandle) {
        toggleHandle.innerHTML = '&#10095;'; // '>' (collapse)
        toggleHandle.title = 'Thu gọn';
      }
    }

    function closePanel() {
      panel.classList.add('collapsed');
      if (toggleHandle) {
        toggleHandle.innerHTML = '&#10094;'; // '<' (expand)
        toggleHandle.title = 'Mở rộng';
      }
    }

    // Panel Toggle
    badge.addEventListener('click', openPanel);
    btnClose.addEventListener('click', closePanel);
    
    if (toggleHandle) {
      toggleHandle.addEventListener('click', () => {
        if (panel.classList.contains('collapsed')) {
          openPanel();
        } else {
          closePanel();
        }
      });
    }

    // Settings Toggle
    btnSettings.addEventListener('click', () => {
      settingsOverlay.classList.add('open');
    });

    settingsBack.addEventListener('click', () => {
      settingsOverlay.classList.remove('open');
    });

    // Save Settings
    btnSaveSettings.addEventListener('click', () => {
      const apiKey = document.getElementById('cccd-api-key').value.trim();
      const roomNum = document.getElementById('cccd-room-num').value.trim();
      const stayDays = document.getElementById('cccd-stay-days').value;
      const stayReason = document.getElementById('cccd-stay-reason').value;

      chrome.storage.local.set({
        geminiApiKey: apiKey,
        defaultRoomNum: roomNum,
        defaultStayDays: stayDays,
        defaultStayReason: stayReason
      }, () => {
        settingsOverlay.classList.remove('open');
        showFloatingNotification('Đã lưu cấu hình thành công!', 'success');
      });
    });

    // Drag and Drop Image File
    dropZone.addEventListener('click', (e) => {
      if (e.target !== btnRemovePreview) {
        fileInput.click();
      }
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        addFilesToQueue(files);
      }
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files.length > 0) {
        addFilesToQueue(fileInput.files);
      }
    });

    // Clipboard Paste Image (Ctrl+V anywhere in the browser when panel is open)
    window.addEventListener('paste', (e) => {
      if (panel.classList.contains('collapsed')) return;
      
      const items = (e.clipboardData || e.originalEvent.clipboardData).items;
      for (let item of items) {
        if (item.type.indexOf('image') !== -1) {
          const blob = item.getAsFile();
          const customFile = new File([blob], `Clipboard-${Date.now().toString().slice(-4)}.png`, { type: blob.type });
          addFilesToQueue([customFile]);
          e.preventDefault();
          break;
        }
      }
    });

    // Remove Preview (clears or deletes current item)
    btnRemovePreview.addEventListener('click', (e) => {
      e.stopPropagation();
      if (currentQueueIndex >= 0 && currentQueueIndex < queue.length) {
        removeQueueItem(queue[currentQueueIndex].id);
      } else {
        resetImagePreview();
      }
    });

    // Queue Navigation and actions
    const navPrev = document.getElementById('cccd-nav-prev');
    const navNext = document.getElementById('cccd-nav-next');
    const queueClear = document.getElementById('cccd-queue-clear');

    if (navPrev) {
      navPrev.addEventListener('click', () => {
        if (currentQueueIndex > 0) selectQueueItem(currentQueueIndex - 1);
      });
    }

    if (navNext) {
      navNext.addEventListener('click', () => {
        if (currentQueueIndex < queue.length - 1) selectQueueItem(currentQueueIndex + 1);
      });
    }

    if (queueClear) {
      queueClear.addEventListener('click', () => {
        clearQueue();
      });
    }

    // Autofill trigger buttons
    btnAutofill.addEventListener('click', () => {
      runAutofillFlow(false);
    });

    btnAutofillSubmit.addEventListener('click', () => {
      runAutofillFlow(true);
    });

    const btnBatch = document.getElementById('cccd-btn-autofill-batch');
    if (btnBatch) {
      btnBatch.addEventListener('click', () => {
        startBatchDeclaration();
      });
    }

    // Tab switching
    const tabVn = document.getElementById('cccd-tab-vn');
    const tabForeign = document.getElementById('cccd-tab-foreign');
    if (tabVn) {
      tabVn.addEventListener('click', () => {
        switchTab('vn');
        if (saveCurrentInputsToQueueFn) saveCurrentInputsToQueueFn();
      });
    }
    if (tabForeign) {
      tabForeign.addEventListener('click', () => {
        switchTab('foreign');
        if (saveCurrentInputsToQueueFn) saveCurrentInputsToQueueFn();
      });
    }

    // Sync panel inputs changes back to the current queue item
    const saveCurrentInputsToQueue = () => {
      if (currentQueueIndex >= 0 && currentQueueIndex < queue.length) {
        const item = queue[currentQueueIndex];
        if (!item.data) item.data = {};
        
        item.data.id_number = document.getElementById('cccd-val-id').value.trim();
        item.data.full_name = document.getElementById('cccd-val-name').value.trim();
        item.data.birth_date = document.getElementById('cccd-val-dob').value.trim();
        item.data.gender = document.getElementById('cccd-val-gender').value;
        item.data.phone = document.getElementById('cccd-val-phone').value.trim();
        item.data.province = document.getElementById('cccd-val-province').value.trim();
        item.data.district = document.getElementById('cccd-val-district').value.trim();
        item.data.ward = document.getElementById('cccd-val-ward').value.trim();
        item.data.street_address = document.getElementById('cccd-val-street').value.trim();
        
        const natVal = document.getElementById('cccd-val-nationality');
        if (natVal) {
          item.data.nationality = natVal.value.trim();
        }
        
        item.data.room_num = document.getElementById('cccd-room-num').value.trim();
        item.data.stay_days = parseInt(document.getElementById('cccd-stay-days').value) || 1;
        item.data.checkin_date = document.getElementById('cccd-checkin-date').value;
        item.data.stay_reason = document.getElementById('cccd-stay-reason').value;
        
        const activeTab = document.getElementById('cccd-tab-foreign')?.classList.contains('active') ? 'Passport' : 'CCCD';
        item.data.document_type = activeTab;
        
        saveQueueToStorage();
      }
    };
    saveCurrentInputsToQueueFn = saveCurrentInputsToQueue;

    const inputIds = [
      'cccd-val-id', 'cccd-val-name', 'cccd-val-dob', 'cccd-val-gender',
      'cccd-val-phone', 'cccd-val-province', 'cccd-val-district',
      'cccd-val-ward', 'cccd-val-street', 'cccd-val-nationality',
      'cccd-room-num', 'cccd-stay-days', 'cccd-checkin-date', 'cccd-stay-reason'
    ];
    
    inputIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', saveCurrentInputsToQueue);
        el.addEventListener('change', saveCurrentInputsToQueue);
      }
    });

    // Export Excel / XML handlers
    const btnExportExcel = document.getElementById('cccd-btn-export-excel');
    const btnExportXml = document.getElementById('cccd-btn-export-xml');
    
    if (btnExportExcel) {
      btnExportExcel.addEventListener('click', exportQueueToExcel);
    }
    if (btnExportXml) {
      btnExportXml.addEventListener('click', exportQueueToXML);
    }
    
    loadExcelTemplateData();
  }

  function base64ToArrayBuffer(base64) {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  function loadExcelTemplateData() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'fetchTemplate' }, (response) => {
        if (response && response.success && response.base64) {
          try {
            const arrayBuffer = base64ToArrayBuffer(response.base64);
            const workbook = XLSX.read(arrayBuffer, { type: 'array' });
            cachedWorkbookData = workbook;
            
            // Populate nationality dropdown
            const danhMucSheet = workbook.Sheets['DANH_MUC'];
            if (danhMucSheet) {
              const rows = XLSX.utils.sheet_to_json(danhMucSheet);
              const nationalities = rows.map(r => r['QUỐC TỊCH']).filter(Boolean);
              const uniqueNats = Array.from(new Set(nationalities)).sort();
              
              const natSelect = document.getElementById('cccd-val-nationality');
              if (natSelect) {
                natSelect.innerHTML = '<option value="">Chọn quốc tịch</option>';
                
                uniqueNats.forEach(nat => {
                  const parts = nat.split(' - ');
                  const code = parts[0] ? parts[0].trim() : '';
                  const option = document.createElement('option');
                  option.value = code;
                  option.textContent = nat;
                  natSelect.appendChild(option);
                });
                
                natSelect.value = 'VNM';
              }
            }
            resolve(true);
            return;
          } catch (err) {
            console.error('Error parsing excel template in loadExcelTemplateData:', err);
          }
        }
        
        console.warn('Failed to load excel template from background context, using fallback list');
        const natSelect = document.getElementById('cccd-val-nationality');
        if (natSelect) {
          natSelect.innerHTML = `
            <option value="">Chọn quốc tịch</option>
            <option value="VNM">VNM - Viet Nam</option>
            <option value="USA">USA - United States</option>
            <option value="GBR">GBR - United Kingdom</option>
            <option value="KOR">KOR - Korea</option>
            <option value="JPN">JPN - Japan</option>
            <option value="CHN">CHN - China</option>
            <option value="RUS">RUS - Russian Federation</option>
            <option value="AUS">AUS - Australia</option>
            <option value="NZL">NZL - New Zealand</option>
            <option value="CAN">CAN - Canada</option>
            <option value="FRA">FRA - France</option>
            <option value="D">D - Germany</option>
            <option value="SGP">SGP - Singapore</option>
            <option value="THA">THA - Thailand</option>
          `;
          natSelect.value = 'VNM';
        }
        resolve(false);
      });
    });
  }

  function getCountryISOCode(name) {
    if (!name) return '';
    const cleanName = name.trim().toLowerCase()
      .normalize("NFC")
      .replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a")
      .replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e")
      .replace(/ì|í|ị|ỉ|ĩ/g, "i")
      .replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o")
      .replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u")
      .replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y")
      .replace(/đ/g, "d");

    if (cleanName.includes('viet nam') || cleanName === 'vnm') return 'VNM';
    if (cleanName.includes('my') || cleanName.includes('hoa ky') || cleanName.includes('usa') || cleanName.includes('united states')) return 'USA';
    if (cleanName.includes('anh') || cleanName.includes('united kingdom') || cleanName.includes('uk') || cleanName === 'gbr') return 'GBR';
    if (cleanName.includes('han quoc') || cleanName.includes('korea') || cleanName === 'kor') return 'KOR';
    if (cleanName.includes('nhat ban') || cleanName.includes('japan') || cleanName === 'jpn') return 'JPN';
    if (cleanName.includes('trung quoc') || cleanName.includes('china') || cleanName === 'chn') return 'CHN';
    if (cleanName.includes('phap') || cleanName.includes('france') || cleanName === 'fra') return 'FRA';
    if (cleanName.includes('duc') || cleanName.includes('germany') || cleanName === 'deu') return 'D';
    if (cleanName.includes('nga') || cleanName.includes('russia') || cleanName === 'rus') return 'RUS';
    if (cleanName.includes('singapore') || cleanName === 'sgp') return 'SGP';
    if (cleanName.includes('thai lan') || cleanName.includes('thailand') || cleanName === 'tha') return 'THA';
    if (cleanName.includes('lao') || cleanName.includes('laos') || cleanName === 'lao') return 'LAO';
    if (cleanName.includes('campuchia') || cleanName.includes('cambodia') || cleanName === 'khm') return 'KHM';
    if (cleanName.includes('uc') || cleanName.includes('australia') || cleanName === 'aus') return 'AUS';
    if (cleanName.includes('canada') || cleanName === 'can') return 'CAN';
    if (cleanName.includes('dai loan') || cleanName.includes('taiwan') || cleanName === 'twn') return 'TWN';
    if (cleanName.includes('hong kong') || cleanName === 'hkg') return 'HKG';
    if (cleanName.includes('y') || cleanName.includes('italy') || cleanName === 'ita') return 'ITA';
    if (cleanName.includes('tay ban nha') || cleanName.includes('spain') || cleanName === 'esp') return 'ESP';
    if (cleanName.includes('thuy si') || cleanName.includes('switzerland') || cleanName === 'che') return 'CHE';
    if (cleanName.includes('thuy dien') || cleanName.includes('sweden') || cleanName === 'swe') return 'SWE';
    if (cleanName.includes('ha lan') || cleanName.includes('netherlands') || cleanName === 'nld') return 'NLD';
    if (cleanName.includes('bi') || cleanName.includes('belgium') || cleanName === 'bel') return 'BEL';
    if (cleanName.includes('an do') || cleanName.includes('india') || cleanName === 'ind') return 'IND';
    if (cleanName.includes('malaysia') || cleanName === 'mys') return 'MYS';
    if (cleanName.includes('philippines') || cleanName === 'phl') return 'PHL';
    if (cleanName.includes('indonesia') || cleanName === 'idn') return 'IDN';
    if (cleanName.includes('myanmar') || cleanName === 'mmr') return 'MMR';
    if (cleanName.includes('new zealand') || cleanName === 'nzl' || cleanName.includes('tan tay lan') || cleanName.includes('niu di lan')) return 'NZL';

    if (name.trim().length === 3) {
      return name.trim().toUpperCase();
    }

    // Dynamic lookup from Excel template database sheet
    if (cachedWorkbookData) {
      try {
        const danhMucSheet = cachedWorkbookData.Sheets['DANH_MUC'];
        if (danhMucSheet) {
          const rows = XLSX.utils.sheet_to_json(danhMucSheet);
          const nationalities = rows.map(r => r['QUỐC TỊCH']).filter(Boolean);
          const match = nationalities.find(nat => {
            const parts = nat.split(' - ');
            if (parts.length >= 2) {
              const engName = parts.slice(1).join(' - ').trim().toLowerCase();
              const normEng = cleanVietnameseAccent(engName);
              return normEng === cleanName || normEng.includes(cleanName) || cleanName.includes(normEng);
            }
            return false;
          });
          
          if (match) {
            const code = match.split(' - ')[0].trim().toUpperCase();
            console.log(`[Nationality Lookup] Dynamically matched "${name}" to code "${code}" (${match})`);
            return code;
          }
        }
      } catch (err) {
        console.error('Error matching nationality dynamically:', err);
      }
    }

    return name;
  }

  // 2.5. Switch layout view based on tab mode (CCCD vs Passport)
  function switchTab(tab) {
    currentTab = tab;
    const tabVn = document.getElementById('cccd-tab-vn');
    const tabForeign = document.getElementById('cccd-tab-foreign');
    const addressFields = document.getElementById('cccd-address-fields-wrapper');
    const natGroup = document.getElementById('cccd-group-nationality');
    const idLabel = document.getElementById('cccd-label-id');
    const sectionTitle = document.getElementById('cccd-section-title-ocr');
    const uploadZoneText = document.querySelector('#cccd-drop-zone .cccd-upload-text');

    if (tab === 'vn') {
      if (tabVn) tabVn.classList.add('active');
      if (tabForeign) tabForeign.classList.remove('active');
      if (addressFields) addressFields.style.display = 'block';
      if (natGroup) natGroup.style.display = 'none';
      if (idLabel) idLabel.innerText = 'Số định danh / CCCD';
      if (sectionTitle) sectionTitle.innerText = '3. Kết quả trích xuất CCCD';
      if (uploadZoneText) uploadZoneText.innerText = 'Kéo thả ảnh CCCD hoặc click để chọn';
      
      const natVal = document.getElementById('cccd-val-nationality');
      if (natVal) {
        natVal.value = 'VNM';
      }
    } else {
      if (tabVn) tabVn.classList.remove('active');
      if (tabForeign) tabForeign.classList.add('active');
      if (addressFields) addressFields.style.display = 'none';
      if (natGroup) natGroup.style.display = 'block';
      if (idLabel) idLabel.innerText = 'Số hộ chiếu';
      if (sectionTitle) sectionTitle.innerText = '3. Kết quả trích xuất Hộ chiếu';
      if (uploadZoneText) uploadZoneText.innerText = 'Kéo thả ảnh Hộ chiếu hoặc click để chọn';
      
      const natVal = document.getElementById('cccd-val-nationality');
      if (natVal) {
        if (natVal.value === 'VNM' || natVal.value === 'Việt Nam') {
          natVal.value = '';
        }
      }
    }
  }

  // 3. Reset image preview state
  function resetImagePreview() {
    const previewContainer = document.getElementById('cccd-preview-container');
    const previewImg = document.getElementById('cccd-preview-img');
    const fileInput = document.getElementById('cccd-file-input');
    const btnAutofill = document.getElementById('cccd-btn-autofill');
    const btnAutofillSubmit = document.getElementById('cccd-btn-autofill-submit');

    previewContainer.style.display = 'none';
    previewImg.src = '';
    fileInput.value = '';
    cccdData = null;

    btnAutofill.disabled = true;
    btnAutofillSubmit.disabled = true;
  }

  // 4. Queue Management Functions
  function saveQueueToStorage() {
    const storageQueue = queue.map(item => ({
      id: item.id,
      name: item.name,
      status: item.status,
      data: item.data,
      error: item.error,
      submitted: item.submitted
    }));
    chrome.storage.local.set({
      cccdQueue: storageQueue,
      cccdQueueIndex: currentQueueIndex
    });
  }

  function addFilesToQueue(files) {
    if (!files || files.length === 0) return;
    
    const queueSection = document.getElementById('cccd-queue-section');
    if (queueSection) {
      queueSection.style.display = 'block';
    }

    Array.from(files).forEach(file => {
      if (!file.type.startsWith('image/')) return;
      
      const item = {
        id: Date.now() + '-' + Math.random().toString(36).substr(2, 9),
        name: file.name,
        file: file,
        base64: null,
        status: 'pending', // pending, processing, success, error
        data: null,
        error: null,
        submitted: false
      };
      
      queue.push(item);
    });

    saveQueueToStorage();
    renderQueueUI();
    processQueueNext();
  }

  function renderQueueUI() {
    const queueList = document.getElementById('cccd-queue-list');
    const queueCount = document.getElementById('cccd-queue-count');
    const queueNavigator = document.getElementById('cccd-queue-navigator');
    const navInfo = document.getElementById('cccd-nav-info');
    const navPrev = document.getElementById('cccd-nav-prev');
    const navNext = document.getElementById('cccd-nav-next');
    const queueSection = document.getElementById('cccd-queue-section');

    if (queue.length === 0) {
      if (queueSection) queueSection.style.display = 'none';
      if (queueNavigator) queueNavigator.style.display = 'none';
      return;
    }

    if (queueSection) queueSection.style.display = 'block';

    const completedCount = queue.filter(item => item.status === 'success' || item.status === 'error').length;
    if (queueCount) {
      queueCount.innerText = `${completedCount}/${queue.length}`;
    }

    if (queueList) {
      queueList.innerHTML = '';
      queue.forEach((item, index) => {
        const itemEl = document.createElement('div');
        itemEl.className = `cccd-queue-item ${index === currentQueueIndex ? 'active' : ''}`;
        
        let statusText = 'Đang chờ...';
        let statusClass = 'cccd-status-pending';
        if (item.status === 'processing') {
          statusText = 'Đang nhận dạng...';
          statusClass = 'cccd-status-processing';
        } else if (item.status === 'success') {
          if (item.submitted) {
            statusText = `✓ ${item.data && item.data.full_name ? item.data.full_name : 'Sẵn sàng'} (Đã gửi)`;
            statusClass = 'cccd-status-success';
          } else {
            statusText = item.data && item.data.full_name ? item.data.full_name : 'Sẵn sàng';
            statusClass = 'cccd-status-success';
          }
        } else if (item.status === 'error') {
          statusText = 'Lỗi nhận diện';
          statusClass = 'cccd-status-error';
        }

        itemEl.innerHTML = `
          <img class="cccd-queue-thumb" id="cccd-thumb-${item.id}" src="">
          <div class="cccd-queue-info">
            <span class="cccd-queue-name" title="${item.name}">${index + 1}. ${item.name}</span>
            <span class="cccd-queue-status ${statusClass}">${statusText}</span>
          </div>
          <button class="cccd-queue-remove-btn" data-id="${item.id}" title="Xóa">&times;</button>
        `;

        if (item.file) {
          const reader = new FileReader();
          reader.onload = function(e) {
            const thumbImg = document.getElementById(`cccd-thumb-${item.id}`);
            if (thumbImg) thumbImg.src = e.target.result;
          };
          reader.readAsDataURL(item.file);
        } else {
          const thumbImg = document.getElementById(`cccd-thumb-${item.id}`);
          if (thumbImg) thumbImg.style.display = 'none';
        }

        itemEl.addEventListener('click', (e) => {
          if (e.target.classList.contains('cccd-queue-remove-btn')) {
            e.stopPropagation();
            removeQueueItem(item.id);
            return;
          }
          selectQueueItem(index);
        });

        queueList.appendChild(itemEl);
      });
    }

    if (queue.length > 0) {
      if (queueNavigator) queueNavigator.style.display = 'flex';
      if (navInfo) {
        navInfo.innerText = `${currentQueueIndex >= 0 ? currentQueueIndex + 1 : 0} / ${queue.length}`;
      }
      if (navPrev) navPrev.disabled = currentQueueIndex <= 0;
      if (navNext) navNext.disabled = currentQueueIndex < 0 || currentQueueIndex >= queue.length - 1;
    } else {
      if (queueNavigator) queueNavigator.style.display = 'none';
    }

    // Update batch button display and text
    const btnBatch = document.getElementById('cccd-btn-autofill-batch');
    if (btnBatch) {
      btnBatch.style.display = queue.length > 1 ? 'block' : 'none';
      const hasReadyUnsubmitted = queue.some(item => item.status === 'success' && !item.submitted);
      btnBatch.disabled = !hasReadyUnsubmitted || isBatchRunning;
      if (isBatchRunning) {
        btnBatch.innerText = 'Đang khai báo hàng loạt...';
      } else {
        btnBatch.innerText = 'Khai báo Hàng loạt';
      }
    }
  }

  function removeQueueItem(id) {
    const index = queue.findIndex(item => item.id === id);
    if (index === -1) return;
    
    queue.splice(index, 1);
    
    if (currentQueueIndex === index) {
      if (queue.length > 0) {
        selectQueueItem(Math.min(index, queue.length - 1));
      } else {
        currentQueueIndex = -1;
        resetImagePreview();
      }
    } else if (currentQueueIndex > index) {
      currentQueueIndex--;
    }
    
    saveQueueToStorage();
    renderQueueUI();
    processQueueNext();
  }

  function clearQueue() {
    queue = [];
    currentQueueIndex = -1;
    isBatchRunning = false;
    chrome.storage.local.set({ cccdBatchRunning: false });
    resetImagePreview();
    saveQueueToStorage();
    renderQueueUI();
  }

  function selectQueueItem(index) {
    if (index < 0 || index >= queue.length) return;
    currentQueueIndex = index;
    saveQueueToStorage();
    
    const item = queue[index];

    const previewImg = document.getElementById('cccd-preview-img');
    const previewContainer = document.getElementById('cccd-preview-container');
    
    if (item.file) {
      const reader = new FileReader();
      reader.onload = function(e) {
        if (previewImg) previewImg.src = e.target.result;
        if (previewContainer) previewContainer.style.display = 'flex';
      };
      reader.readAsDataURL(item.file);
    } else {
      if (previewImg) previewImg.src = '';
      if (previewContainer) previewContainer.style.display = 'none';
    }

    if (item.status === 'success' && item.data) {
      cccdData = item.data;
      const isPassport = item.data.document_type === 'Passport';

      switchTab(isPassport ? 'foreign' : 'vn');

      document.getElementById('cccd-val-id').value = item.data.id_number || '';
      document.getElementById('cccd-val-name').value = item.data.full_name || '';
      document.getElementById('cccd-val-dob').value = item.data.birth_date || '';
      document.getElementById('cccd-val-gender').value = item.data.gender || '';
      document.getElementById('cccd-val-province').value = item.data.province || '';
      document.getElementById('cccd-val-district').value = item.data.district || '';
      document.getElementById('cccd-val-ward').value = item.data.ward || '';
      document.getElementById('cccd-val-street').value = item.data.street_address || '';
      
      const natVal = document.getElementById('cccd-val-nationality');
      if (natVal) {
        natVal.value = isPassport ? getCountryISOCode(item.data.nationality) : 'VNM';
      }

      if (item.data.room_num !== undefined) document.getElementById('cccd-room-num').value = item.data.room_num;
      if (item.data.stay_days !== undefined) document.getElementById('cccd-stay-days').value = item.data.stay_days;
      if (item.data.checkin_date !== undefined) document.getElementById('cccd-checkin-date').value = item.data.checkin_date;
      if (item.data.stay_reason !== undefined) document.getElementById('cccd-stay-reason').value = item.data.stay_reason;

      document.getElementById('cccd-btn-autofill').disabled = false;
      document.getElementById('cccd-btn-autofill-submit').disabled = false;
    } else {
      cccdData = null;
      document.getElementById('cccd-val-id').value = '';
      document.getElementById('cccd-val-name').value = '';
      document.getElementById('cccd-val-dob').value = '';
      document.getElementById('cccd-val-gender').value = '';
      document.getElementById('cccd-val-province').value = '';
      document.getElementById('cccd-val-district').value = '';
      document.getElementById('cccd-val-ward').value = '';
      document.getElementById('cccd-val-street').value = '';
      
      const natVal = document.getElementById('cccd-val-nationality');
      if (natVal) natVal.value = '';

      document.getElementById('cccd-btn-autofill').disabled = true;
      document.getElementById('cccd-btn-autofill-submit').disabled = true;
    }

    renderQueueUI();
  }

  function processQueueNext() {
    const activeProcessing = queue.find(item => item.status === 'processing');
    if (activeProcessing) return;

    const nextItem = queue.find(item => item.status === 'pending');
    if (!nextItem) {
      console.log("[Queue Process] No more pending items in queue");
      return;
    }

    nextItem.status = 'processing';
    saveQueueToStorage();
    renderQueueUI();

    if (!nextItem.file) {
      // If file is missing (restored from storage but wasn't processed)
      nextItem.status = 'error';
      nextItem.error = 'File lost on reload';
      saveQueueToStorage();
      renderQueueUI();
      setTimeout(processQueueNext, 100);
      return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
      const base64Data = e.target.result;
      const base64Payload = base64Data.split(',')[1];
      const mimeType = nextItem.file.type;

      chrome.storage.local.get(['geminiApiKey'], (res) => {
        const apiKey = res.geminiApiKey;
        if (!apiKey) {
          showFloatingNotification('Vui lòng nhập Gemini API Key trong Cài đặt!', 'error');
          nextItem.status = 'error';
          nextItem.error = 'Missing API Key';
          saveQueueToStorage();
          renderQueueUI();
          return;
        }

        chrome.runtime.sendMessage({
          action: 'performOCR',
          base64Image: base64Payload,
          mimeType: mimeType,
          apiKey: apiKey
        }, (response) => {
          if (response && response.success) {
            nextItem.status = 'success';
            nextItem.data = response.data;
            saveQueueToStorage();
            
            const nextItemIndex = queue.findIndex(item => item.id === nextItem.id);
            if (currentQueueIndex === -1) {
              selectQueueItem(nextItemIndex);
            } else if (currentQueueIndex === nextItemIndex) {
              selectQueueItem(currentQueueIndex);
            }
          } else {
            nextItem.status = 'error';
            nextItem.error = response ? response.error : 'Unknown OCR error';
            saveQueueToStorage();
            showFloatingNotification(`Lỗi xử lý tệp ${nextItem.name}`, 'error');
          }
          
          renderQueueUI();
          setTimeout(processQueueNext, 300);
        });
      });
    };
    reader.readAsDataURL(nextItem.file);
  }


  // Helper function to show notifications on the web page
  function showFloatingNotification(msg, type = 'success') {
    let container = document.getElementById('cccd-notification-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'cccd-notification-container';
      container.style.cssText = `
        position: fixed;
        top: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10000000;
        display: flex;
        flex-direction: column;
        gap: 8px;
        pointer-events: none;
      `;
      document.body.appendChild(container);
    }

    const item = document.createElement('div');
    item.style.cssText = `
      background: ${type === 'success' ? '#065f46' : '#991b1b'};
      color: #ffffff;
      padding: 12px 24px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 10px 25px rgba(0,0,0,0.3);
      border: 1px solid ${type === 'success' ? 'rgba(52,211,153,0.3)' : 'rgba(248,113,113,0.3)'};
      opacity: 0;
      transform: translateY(-20px);
      transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      font-family: system-ui, sans-serif;
    `;
    item.innerText = msg;
    container.appendChild(item);

    // Trigger transition
    setTimeout(() => {
      item.style.opacity = '1';
      item.style.transform = 'translateY(0)';
    }, 50);

    // Self destroy
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transform = 'translateY(-20px)';
      setTimeout(() => item.remove(), 300);
    }, 3500);
  }



  function fillFormViaMainWorld(data) {
    return new Promise((resolve) => {
      const handleResponse = (e) => {
        window.removeEventListener('cccd-fill-form-response', handleResponse);
        resolve(e.detail.success);
      };
      window.addEventListener('cccd-fill-form-response', handleResponse);
      
      window.dispatchEvent(new CustomEvent('cccd-fill-form-request', {
        detail: data
      }));
      
      setTimeout(() => {
        window.removeEventListener('cccd-fill-form-response', handleResponse);
        resolve(false);
      }, 1000);
    });
  }

  function findDropdownInputElement(keywords) {
    const containers = [];
    const guestContainer = getGuestFormContainer();
    if (guestContainer) {
      containers.push(guestContainer);
    }
    containers.push(document);
    
    let dropdownElement = null;
    
    for (const root of containers) {
      // Method 1: Find label containing keywords
      const labels = Array.from(root.querySelectorAll('label, span, .ant-form-item-label, div[class*="label"]'))
        .filter(l => !l.closest('#cccd-ocr-panel'));
      for (const kw of keywords) {
        const matchLabels = labels.filter(l => matchKeyword(l.innerText, kw));
        if (matchLabels.length > 0) {
          for (let i = matchLabels.length - 1; i >= 0; i--) {
            const matchLabel = matchLabels[i];
            const forId = matchLabel.getAttribute('for');
            if (forId) {
              dropdownElement = document.getElementById(forId);
            }
            if (!dropdownElement) {
              const formItem = matchLabel.closest('.ant-form-item, .form-group, .form-item, tr, div[class*="group"], div[class*="item"]');
              if (formItem) {
                dropdownElement = formItem.querySelector('select, input, [role="combobox"], .el-select, .ng-select, .select2, div[class*="select"], .ant-select');
              }
            }
            if (!dropdownElement) {
              const parent = matchLabel.parentElement;
              dropdownElement = parent.querySelector('select, input, [role="combobox"], .el-select, .ng-select, .select2, div[class*="select"], .ant-select');
            }
            if (dropdownElement) break;
          }
        }
        if (dropdownElement) break;
      }
      if (dropdownElement) break;
      
      // Method 2: Search placeholders or attributes directly
      const inputs = Array.from(root.querySelectorAll('input, div[role="combobox"], div[class*="select"], .ant-select'))
        .filter(i => !i.closest('#cccd-ocr-panel'));
      for (const kw of keywords) {
        const matches = inputs.filter(inp => {
          const id = inp.getAttribute('id') || '';
          const ph = inp.getAttribute('placeholder') || '';
          const name = inp.getAttribute('name') || '';
          const aria = inp.getAttribute('aria-label') || '';
          const cls = inp.className || '';
          return matchKeyword(id, kw) || matchKeyword(ph, kw) || matchKeyword(name, kw) || matchKeyword(aria, kw) || matchKeyword(cls, kw);
        });
        if (matches.length > 0) {
          dropdownElement = matches[matches.length - 1];
          break;
        }
      }
      if (dropdownElement) break;
    }
    
    if (dropdownElement) {
      if (dropdownElement.tagName === 'INPUT') return dropdownElement;
      return dropdownElement.querySelector('input') || dropdownElement;
    }
    return null;
  }

  function fillDropdownFieldsViaMainWorld(gender, stayReason, nationality) {
    return new Promise((resolve) => {
      // Resolve elements and assign temporary IDs
      const genderEl = findDropdownInputElement(['giới tính', 'gioi tinh', 'gioitinh']);
      const stayReasonEl = findDropdownInputElement(['lý do', 'ly do', 'lý do lưu trú', 'ly do cu tru', 'lý do cư trú', 'ly_do']);
      const nationalityEl = findDropdownInputElement(['quốc tịch', 'quoc tich', 'nationality']);
      
      const assignTempId = (el, prefix) => {
        if (!el) return null;
        if (el.id) return `#${el.id}`;
        const tempId = `${prefix}-${Math.random().toString(36).substr(2, 9)}`;
        el.id = tempId;
        return `#${tempId}`;
      };
      
      const genderSelector = assignTempId(genderEl, 'temp-gender');
      const stayReasonSelector = assignTempId(stayReasonEl, 'temp-stay-reason');
      const nationalitySelector = assignTempId(nationalityEl, 'temp-nationality');
      
      console.log("[Autofill Content] Resolved dropdown selectors:", { genderSelector, stayReasonSelector, nationalitySelector });
      
      const handleResponse = (e) => {
        window.removeEventListener('cccd-fill-dropdowns-response', handleResponse);
        
        // Clean up temporary IDs
        const cleanupTempId = (el) => {
          if (el && el.id && el.id.startsWith('temp-')) {
            el.removeAttribute('id');
          }
        };
        cleanupTempId(genderEl);
        cleanupTempId(stayReasonEl);
        cleanupTempId(nationalityEl);
        
        resolve(e.detail.success);
      };
      window.addEventListener('cccd-fill-dropdowns-response', handleResponse);
      
      window.dispatchEvent(new CustomEvent('cccd-fill-dropdowns-request', {
        detail: { 
          gender, 
          stay_reason: stayReason, 
          nationality,
          genderSelector,
          stayReasonSelector,
          nationalitySelector
        }
      }));
      
      setTimeout(() => {
        window.removeEventListener('cccd-fill-dropdowns-response', handleResponse);
        
        // Clean up temporary IDs on timeout as well
        const cleanupTempId = (el) => {
          if (el && el.id && el.id.startsWith('temp-')) {
            el.removeAttribute('id');
          }
        };
        cleanupTempId(genderEl);
        cleanupTempId(stayReasonEl);
        cleanupTempId(nationalityEl);
        
        resolve(false);
      }, 3000); // 3 seconds timeout for dropdown automation
    });
  }

  // 5.5. Batch Declaration Loop
  function startBatchDeclaration() {
    isBatchRunning = true;
    chrome.storage.local.set({ cccdBatchRunning: true });
    showFloatingNotification('Bắt đầu khai báo hàng loạt...', 'success');
    runNextBatchStep();
  }

  async function runNextBatchStep() {
    if (!isBatchRunning) return;

    // Find the next successful guest that has not been submitted yet
    const nextIdx = queue.findIndex(item => item.status === 'success' && !item.submitted);
    if (nextIdx === -1) {
      isBatchRunning = false;
      chrome.storage.local.set({ cccdBatchRunning: false });
      showFloatingNotification('Đã hoàn thành khai báo toàn bộ hàng đợi!', 'success');
      renderQueueUI();
      return;
    }

    // Select the guest
    selectQueueItem(nextIdx);
    await sleep(500);

    // Mark as submitted before clicking submit to prevent double-submissions on reload
    queue[nextIdx].submitted = true;
    saveQueueToStorage();
    renderQueueUI();

    showFloatingNotification(`Đang khai báo: ${queue[nextIdx].data.full_name}...`, 'success');

    // Run autofill and submit
    await runAutofillFlow(true);

    // Wait for the form to reset/clear
    let secondsWaited = 0;
    const maxWait = 20; // 10 seconds total (20 * 500ms)
    const interval = setInterval(async () => {
      secondsWaited++;
      
      const nameInput = document.querySelector('input[id*="hoVaTen"]');
      const idInput = document.querySelector('input[id*="soGiayTo"]');
      
      // If the input elements do not exist or their values are empty, the form has reset/cleared!
      const isFormCleared = (!nameInput || nameInput.value === '') && (!idInput || idInput.value === '');
      
      const hasValidationError = document.querySelector('.ant-form-item-explain-error, .el-form-item__error');
      
      if (hasValidationError) {
        clearInterval(interval);
        isBatchRunning = false;
        chrome.storage.local.set({ cccdBatchRunning: false });
        showFloatingNotification(`Tạm dừng khai báo hàng loạt: ${hasValidationError.innerText}`, 'error');
        renderQueueUI();
        return;
      }

      if (isFormCleared || secondsWaited >= maxWait) {
        clearInterval(interval);
        if (isFormCleared) {
          showFloatingNotification('Lưu thành công. Đang tải tiếp khách tiếp theo...', 'success');
          await sleep(1000);
          runNextBatchStep();
        } else {
          isBatchRunning = false;
          chrome.storage.local.set({ cccdBatchRunning: false });
          showFloatingNotification('Tạm dừng khai báo hàng loạt: Hết thời gian phản hồi từ máy chủ.', 'error');
          renderQueueUI();
        }
      }
    }, 500);
  }

  // 6. Form Filling Engine (Logic to target portal components)
  async function runAutofillFlow(submitForm = false) {
    if (!cccdData) {
      showFloatingNotification('Không tìm thấy dữ liệu để điền.', 'error');
      return;
    }

    // Read edited data from panel input fields (in case user modified them)
    const data = {
      id_number: document.getElementById('cccd-val-id').value.trim(),
      full_name: document.getElementById('cccd-val-name').value.trim(),
      birth_date: document.getElementById('cccd-val-dob').value.trim(),
      gender: document.getElementById('cccd-val-gender').value,
      phone: document.getElementById('cccd-val-phone').value.trim(),
      province: document.getElementById('cccd-val-province').value.trim(),
      district: document.getElementById('cccd-val-district').value.trim(),
      ward: document.getElementById('cccd-val-ward').value.trim(),
      street_address: document.getElementById('cccd-val-street').value.trim(),
      nationality: document.getElementById('cccd-val-nationality') ? document.getElementById('cccd-val-nationality').value.trim() : 'Việt Nam',
      
      // Guest travel options
      room_num: document.getElementById('cccd-room-num').value.trim(),
      stay_days: parseInt(document.getElementById('cccd-stay-days').value) || 1,
      checkin_date: document.getElementById('cccd-checkin-date').value,
      stay_reason: document.getElementById('cccd-stay-reason').value
    };

    // Filter/override fields based on active mode tab
    if (currentTab === 'vn') {
      data.nationality = 'Việt Nam';
    } else {
      data.nationality = getCountryISOCode(data.nationality);
      data.province = '';
      data.district = '';
      data.ward = '';
      data.street_address = '';
    }

    showFloatingNotification('Đang điền thông tin tự động...', 'success');

    // Try to fill using the Main World script first (bulletproof React Form Store bridge)
    try {
      console.log("Attempting main world React Form filling...");
      const mainWorldSuccess = await fillFormViaMainWorld(data);
      if (mainWorldSuccess) {
        console.log("Form successfully populated via Main World React Bridge!");
        showFloatingNotification('Đã điền form cực tốc bằng React Bridge!', 'success');
        
        // Save default values for next session
        chrome.storage.local.set({
          defaultRoomNum: data.room_num,
          defaultStayDays: data.stay_days,
          defaultStayReason: data.stay_reason
        });

        // Click validation checkbox and handle submit if requested
        if (submitForm) {
          await sleep(500);
          const checkLabels = Array.from(document.querySelectorAll('label, span, div')).filter(el => {
            return el.innerText && el.innerText.toLowerCase().includes('chịu trách nhiệm trước pháp luật');
          });

          let checkbox = null;
          if (checkLabels.length > 0) {
            const parent = checkLabels[0].parentElement;
            checkbox = parent.querySelector('input[type="checkbox"]') || checkLabels[0].querySelector('input[type="checkbox"]');
            if (!checkbox) {
              checkbox = parent.querySelector('.el-checkbox__input, .el-checkbox, input, [role="checkbox"]');
            }
          }

          if (checkbox) {
            checkbox.click();
            if (checkbox.tagName === 'INPUT') {
              checkbox.checked = true;
              checkbox.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }

          await sleep(300);
          const buttons = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"], .btn'));
          const submitBtn = buttons.find(btn => {
            const text = btn.innerText || btn.value || '';
            return text.toLowerCase().includes('lưu thông tin') || text.toLowerCase().includes('lưu khai báo');
          });

          if (submitBtn) {
            showFloatingNotification('Đang gửi hồ sơ khai báo...', 'success');
            submitBtn.click();
          } else {
            showFloatingNotification('Đã điền xong. Vui lòng tự kiểm tra lại và nhấn gửi.', 'success');
          }
        }
        return; // Complete successfully!
      } else {
        console.log("Main world React filling returned false. Falling back to DOM automation...");
      }
    } catch (e) {
      console.warn("Main World fill failed, falling back to DOM automation:", e);
    }

    // -- FIELD 1: Số giấy tờ hoặc Hộ chiếu --
    await fillTextInputByKeywords(['số giấy tờ', 'số định danh', 'số cccd', 'số cmnd', 'số thẻ cccd', 'nhập số giấy tờ', 'số hộ chiếu', 'nhập số hộ chiếu', 'hộ chiếu'], data.id_number);
    await sleep(350);

    // -- FIELD 2: Họ và tên (Full Name) --
    await fillTextInputByKeywords(['họ và tên', 'họ tên', 'nhập họ và tên', 'họ và tên *'], data.full_name);
    await sleep(350);

    // -- FIELD 3: Ngày sinh (Date of birth) --
    await fillTextInputByKeywords(['ngày sinh', 'ngày sinh *', 'ngày tháng năm sinh'], data.birth_date);
    await sleep(350);

    // -- FIELD 4: Số điện thoại --
    if (data.phone) {
      await fillTextInputByKeywords(['số điện thoại', 'nhập số điện thoại', 'sđt'], data.phone);
      await sleep(350);
    }

    // -- FIELD 5: Số phòng --
    if (data.room_num) {
      await fillTextInputByKeywords(['số phòng', 'số căn hộ', 'số phòng/số căn hộ', 'nhập số phòng'], data.room_num);
      await sleep(350);
    }

    // -- FIELD 6: Địa chỉ chi tiết --
    await fillTextInputByKeywords(['địa chỉ chi tiết', 'nhập địa chỉ chi tiết', 'địa chỉ cư trú chi tiết', 'số nhà'], data.street_address);
    await sleep(350);

    // -- FIELD 6.5: Ngày đến cơ sở lưu trú --
    if (data.checkin_date) {
      const parts = data.checkin_date.split('-');
      if (parts.length === 3) {
        const checkinObj = new Date(data.checkin_date);
        const year = checkinObj.getFullYear();
        const month = String(checkinObj.getMonth() + 1).padStart(2, '0');
        const day = String(checkinObj.getDate()).padStart(2, '0');
        const formattedCheckin = `${day}/${month}/${year}`;
        
        await fillTextInputByKeywords(['ngày đến', 'ngày đến cơ sở lưu trú', 'ngày đến *'], formattedCheckin);
        await sleep(350);
      }
    }

    // -- FIELD 7: Ngày đi dự kiến --
    if (data.checkin_date) {
      const parts = data.checkin_date.split('-');
      if (parts.length === 3) {
        // Calculate and set Departure Date
        const checkinObj = new Date(data.checkin_date);
        checkinObj.setDate(checkinObj.getDate() + data.stay_days);
        const depYear = checkinObj.getFullYear();
        const depMonth = String(checkinObj.getMonth() + 1).padStart(2, '0');
        const depDay = String(checkinObj.getDate()).padStart(2, '0');
        const formattedCheckout = `${depDay}/${depMonth}/${depYear}`;
        
        await fillTextInputByKeywords(['ngày đi dự kiến', 'ngày đi', 'ngày đi dự kiến *'], formattedCheckout);
        await sleep(350);
      }
    }

    // -- DROPDOWNS: Giới tính, Lý do lưu trú & Quốc tịch (Fill via Main World Bridge) --
    console.log("Calling Main World dropdown fill fallback...");
    await fillDropdownFieldsViaMainWorld(data.gender, data.stay_reason, data.nationality);
    await sleep(350);

    // Save default values for next session
    chrome.storage.local.set({
      defaultRoomNum: data.room_num,
      defaultStayDays: data.stay_days,
      defaultStayReason: data.stay_reason
    });

    // -- CHECKBOX & SUBMIT --
    if (submitForm) {
      await sleep(500);
      
      // Look for the legal checkbox: "Tôi xin chịu trách nhiệm..."
      const checkLabels = Array.from(document.querySelectorAll('label, span, div')).filter(el => {
        return el.innerText && el.innerText.toLowerCase().includes('chịu trách nhiệm trước pháp luật');
      });

      let checkbox = null;
      if (checkLabels.length > 0) {
        const parent = checkLabels[0].parentElement;
        checkbox = parent.querySelector('input[type="checkbox"]') || checkLabels[0].querySelector('input[type="checkbox"]');
        if (!checkbox) {
          // Sometimes it is styled div checkbox
          checkbox = parent.querySelector('.el-checkbox__input, .el-checkbox, input, [role="checkbox"]');
        }
      }

      if (checkbox) {
        checkbox.click();
        // Dispatches event
        if (checkbox.tagName === 'INPUT') {
          checkbox.checked = true;
          checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }

      // Try to find the Submit button: "Lưu thông tin", "Khai báo", "Lưu"
      await sleep(300);
      const buttons = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"], .btn'));
      const submitBtn = buttons.find(btn => {
        const text = btn.innerText || btn.value || '';
        return text.toLowerCase().includes('lưu thông tin') || text.toLowerCase().includes('lưu khai báo');
      });

      if (submitBtn) {
        showFloatingNotification('Đang gửi hồ sơ khai báo...', 'success');
        submitBtn.click();
      } else {
        showFloatingNotification('Đã điền xong. Vui lòng tự kiểm tra lại và nhấn gửi.', 'success');
      }
    } else {
      showFloatingNotification('Đã hoàn thành tự động điền form!', 'success');
    }
  }

  // --- EXPORT FUNCTIONS ---

  async function exportQueueToXML() {
    const foreignGuests = queue.filter(item => item.status === 'success' && item.data && item.data.document_type === 'Passport');
    if (foreignGuests.length === 0) {
      showFloatingNotification('Không có khách nước ngoài nào trong hàng đợi để xuất!', 'error');
      return;
    }
    
    // Read current default values from UI to use as fallback
    const defaultRoom = document.getElementById('cccd-room-num').value.trim() || '101';
    const defaultStayDays = parseInt(document.getElementById('cccd-stay-days').value) || 1;
    const defaultCheckin = document.getElementById('cccd-checkin-date').value || new Date().toISOString().split('T')[0];
    const defaultReason = document.getElementById('cccd-stay-reason').value || 'Du lịch, nghỉ dưỡng';

    let xmlContent = '<?xml version="1.0" encoding="UTF-8"?>\n<KHAI_BAO_TAM_TRU>\n';
    
    foreignGuests.forEach((item, index) => {
      const d = item.data;
      const stt = index + 1;
      
      const hoTen = (d.full_name || '').toUpperCase();
      const ngaySinh = d.birth_date || ''; // DD/MM/YYYY
      const gioiTinh = (d.gender || '').toLowerCase().includes('nam') || (d.gender || '').toLowerCase() === 'm' ? 'M' : 'F';
      const quocTich = getCountryISOCode(d.nationality);
      const soHoChieu = d.id_number || '';
      
      const room = d.room_num || defaultRoom;
      const stayDays = parseInt(d.stay_days) || defaultStayDays;
      const checkinVal = d.checkin_date || defaultCheckin; // YYYY-MM-DD
      
      // Format dates
      let checkinFormatted = '';
      let checkoutFormatted = '';
      if (checkinVal) {
        const parts = checkinVal.split('-');
        if (parts.length === 3) {
          const year = parseInt(parts[0], 10);
          const month = parseInt(parts[1], 10) - 1;
          const day = parseInt(parts[2], 10);
          
          const checkinObj = new Date(year, month, day);
          checkinFormatted = `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`;
          
          const checkoutObj = new Date(year, month, day + stayDays);
          checkoutFormatted = `${String(checkoutObj.getDate()).padStart(2, '0')}/${String(checkoutObj.getMonth() + 1).padStart(2, '0')}/${checkoutObj.getFullYear()}`;
        }
      }
      
      let ngaySinhDungDen = 'D';
      if (ngaySinh.length === 4) {
        ngaySinhDungDen = 'Y';
      } else if (ngaySinh.length === 7) {
        ngaySinhDungDen = 'M';
      }
      
      xmlContent += '    <THONG_TIN_KHACH>\n';
      xmlContent += `        <so_thu_tu>${stt}</so_thu_tu>\n`;
      xmlContent += `        <ho_ten>${hoTen}</ho_ten>\n`;
      xmlContent += `        <ngay_sinh>${ngaySinh}</ngay_sinh>\n`;
      xmlContent += `        <ngay_sinh_dung_den>${ngaySinhDungDen}</ngay_sinh_dung_den>\n`;
      xmlContent += `        <gioi_tinh>${gioiTinh}</gioi_tinh>\n`;
      xmlContent += `        <ma_quoc_tich>${quocTich}</ma_quoc_tich>\n`;
      xmlContent += `        <so_ho_chieu>${soHoChieu}</so_ho_chieu>\n`;
      xmlContent += `        <so_phong>${room}</so_phong>\n`;
      xmlContent += `        <ngay_den>${checkinFormatted}</ngay_den>\n`;
      xmlContent += `        <ngay_di_du_kien>${checkoutFormatted}</ngay_di_du_kien>\n`;
      xmlContent += `        <ngay_tra_phong>${checkoutFormatted}</ngay_tra_phong>\n`;
      xmlContent += '    </THONG_TIN_KHACH>\n';
    });
    
    xmlContent += '</KHAI_BAO_TAM_TRU>';
    
    // Download Blob
    const blob = new Blob([xmlContent], { type: 'application/xml;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Danh_Sach_Khai_Bao_Nuoc_Ngoai_${new Date().toISOString().slice(0,10)}.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showFloatingNotification('Đã xuất file XML khách nước ngoài thành công!', 'success');
  }

  async function exportQueueToExcel() {
    const vnGuests = queue.filter(item => item.status === 'success' && item.data && item.data.document_type !== 'Passport');
    if (vnGuests.length === 0) {
      showFloatingNotification('Không có khách Việt Nam nào trong hàng đợi để xuất!', 'error');
      return;
    }
    
    try {
      showFloatingNotification('Đang chuẩn bị xuất file Excel...', 'success');
      
      // 1. Fetch template from background context to bypass page CSP
      const responseBase64 = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ action: 'fetchTemplate' }, (res) => {
          if (res && res.success && res.base64) {
            resolve(res.base64);
          } else {
            reject(new Error(res ? res.error : 'Không thể tải file mẫu từ background context.'));
          }
        });
      });
      const arrayBuffer = base64ToArrayBuffer(responseBase64);
      
      // 2. Parse workbook using SheetJS
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const sheetName = 'DS_KHACH_VIET_NAM_LUU_TRU';
      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet) {
        throw new Error(`Không tìm thấy sheet '${sheetName}' trong file mẫu.`);
      }
      
      // 3. Read lookup sheets for province/ward matching
      const tinhThanhSheet = workbook.Sheets['TINH_THANH'];
      const phuongXaSheet = workbook.Sheets['PHUONG_XA'];
      
      const tinhThanhRows = tinhThanhSheet ? XLSX.utils.sheet_to_json(tinhThanhSheet) : [];
      const phuongXaRows = phuongXaSheet ? XLSX.utils.sheet_to_json(phuongXaSheet) : [];
      
      // Helper function to normalize text for matching
      const normalizeText = (txt) => {
        if (!txt) return '';
        return cleanVietnameseAccent(txt.normalize("NFC").trim().toLowerCase().replace(/\s+/g, ' '));
      };
      
      // 4. Default values from UI
      const defaultRoom = document.getElementById('cccd-room-num').value.trim() || '101';
      const defaultStayDays = parseInt(document.getElementById('cccd-stay-days').value) || 1;
      const defaultCheckin = document.getElementById('cccd-checkin-date').value || new Date().toISOString().split('T')[0];
      const defaultReason = document.getElementById('cccd-stay-reason').value || 'Du lịch, nghỉ dưỡng';
      
      // 5. Append guests starting from Row 3 (Excel row 4, 0-indexed index 3) to overwrite the [EXAMPLE] row
      let rowIndex = 3;
      
      vnGuests.forEach((item, index) => {
        const d = item.data;
        const stt = index + 1;
        
        const hoTen = (d.full_name || '').toUpperCase();
        const ngaySinh = d.birth_date || ''; // DD/MM/YYYY
        
        // Gender mapping: 'M - Nam' or 'F - Nữ'
        const genderLower = (d.gender || '').toLowerCase();
        const gioiTinh = genderLower.includes('nam') || genderLower === 'm' ? 'M - Nam' : 'F - Nữ';
        
        const quocTich = 'VNM - Viet Nam';
        const soGiayTo = d.id_number || '';
        
        let loaiGiayTo = '1 - Thẻ CCCD';
        if (soGiayTo.replace(/\D/g, '').length === 9) {
          loaiGiayTo = '2 - Thẻ CMND';
        }
        
        const tenGiayTo = '';
        const phone = d.phone || '';
        const noiCuTru = '1 - Thường trú';
        
        // Province lookup matching
        let provinceDisplay = d.province || '';
        let matchedProvinceCode = '';
        const normProvince = normalizeText(provinceDisplay);
        if (normProvince) {
          const matchProv = tinhThanhRows.find(r => {
            const entName = normalizeText(r.TENTT || '');
            return normProvince === entName || normProvince.includes(entName) || entName.includes(normProvince);
          });
          if (matchProv) {
            if (matchProv.DISPLAY) {
              provinceDisplay = matchProv.DISPLAY;
            }
            matchedProvinceCode = matchProv.MATT;
          }
        }
        
        // Ward lookup matching
        let wardDisplay = d.ward || '';
        const normWard = normalizeText(wardDisplay);
        if (normWard) {
          const matchWard = phuongXaRows.find(r => {
            if (matchedProvinceCode && String(r.MATT) !== String(matchedProvinceCode)) {
              return false;
            }
            const entName = normalizeText(r.TEN_PHUONG_XA || '');
            return normWard === entName || normWard.includes(entName) || entName.includes(normWard);
          });
          if (matchWard && matchWard.DISPLAY) {
            wardDisplay = matchWard.DISPLAY;
          }
        }
        
        const diaChiChiTiet = d.street_address || '';
        
        // Date formatting
        const room = d.room_num || defaultRoom;
        const stayDays = parseInt(d.stay_days) || defaultStayDays;
        const checkinVal = d.checkin_date || defaultCheckin; // YYYY-MM-DD
        
        let checkinFormatted = '';
        let checkoutFormatted = '';
        if (checkinVal) {
          const parts = checkinVal.split('-');
          if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);
            
            const checkinObj = new Date(year, month, day);
            checkinFormatted = `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`;
            
            const checkoutObj = new Date(year, month, day + stayDays);
            checkoutFormatted = `${String(checkoutObj.getDate()).padStart(2, '0')}/${String(checkoutObj.getMonth() + 1).padStart(2, '0')}/${checkoutObj.getFullYear()}`;
          }
        }
        
        // Reason mapping
        const reasonVal = d.stay_reason || defaultReason;
        const normReason = normalizeText(reasonVal);
        let reasonDisplay = '1 - Du lịch';
        
        const listReasons = [
          '1 - Du lịch', '2 - Công tác', '3 - Học tập', '4 - Thăm viếng', '5 - Hội nghị',
          '6 - Thăm thân', '7 - Từ thiện', '8 - Tổ chức quốc tế', '9 - Kết hôn', '10 - Lãnh sự quán',
          '11 - Viện trợ', '12 - Đại sứ quán', '13 - Định cư', '14 - Tiếp thị', '15 - Báo chí, phóng viên',
          '16 - Thương mại', '17 - Gia hạn thị thực', '18 - Chữa bệnh', '19 - Lao động', '20 - Mục đích khác'
        ];
        
        for (const item of listReasons) {
          const textPart = item.substring(item.indexOf('-') + 1).trim();
          if (matchKeyword(normReason, textPart)) {
            reasonDisplay = item;
            break;
          }
        }
        
        const nhapLyDo = '';
        const ghiChu = '';
        
        const rowData = [
          stt, hoTen, ngaySinh, gioiTinh, quocTich, loaiGiayTo, tenGiayTo, soGiayTo, 
          phone, noiCuTru, provinceDisplay, wardDisplay, diaChiChiTiet, 
          checkinFormatted, checkoutFormatted, room, reasonDisplay, nhapLyDo, ghiChu
        ];
        
        // Write cells in worksheet
        rowData.forEach((val, colIndex) => {
          const cellRef = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex });
          if (worksheet[cellRef]) {
            worksheet[cellRef].v = val;
            worksheet[cellRef].t = typeof val === 'number' ? 'n' : 's';
            if (worksheet[cellRef].w !== undefined) {
              worksheet[cellRef].w = String(val);
            }
          } else {
            worksheet[cellRef] = { t: typeof val === 'number' ? 'n' : 's', v: val };
          }
        });
        
        rowIndex++;
      });
      
      // Update dimensions reference range
      const endRef = XLSX.utils.encode_cell({ r: rowIndex - 1, c: 18 });
      worksheet['!ref'] = `A1:${endRef}`;
      
      // 6. Write workbook and trigger browser download
      const wopts = { bookType: 'xlsx', bookSST: false, type: 'array' };
      const wbout = XLSX.write(workbook, wopts);
      
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Danh_Sach_Khai_Bao_VN_${new Date().toISOString().slice(0,10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      showFloatingNotification('Đã xuất file Excel khách Việt Nam thành công!', 'success');
    } catch (err) {
      console.error('Lỗi khi xuất file Excel:', err);
      showFloatingNotification('Lỗi khi xuất file Excel: ' + err.message, 'error');
    }
  }

  // --- AUTOMATION UTILITIES ---

  // Sleep utility
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Check if an element is visible in the DOM
  function isVisible(el) {
    if (!el) return false;
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }

  // Keyword comparison supporting diacritics removal and string compression (spaces, underscores, etc.)
  function matchKeyword(text, keyword) {
    if (!text || !keyword) return false;
    const t = text.normalize("NFC").toLowerCase();
    const kw = keyword.normalize("NFC").toLowerCase();
    
    if (t.includes(kw)) return true;
    
    const cleanT = cleanVietnameseAccent(t);
    const cleanKw = cleanVietnameseAccent(kw);
    if (cleanT.includes(cleanKw)) return true;
    
    const compressedT = cleanT.replace(/[^a-z0-9]/g, '');
    const compressedKw = cleanKw.replace(/[^a-z0-9]/g, '');
    if (compressedKw && compressedT.includes(compressedKw)) return true;
    
    return false;
  }

  // Helper to normalize date string to target input type
  function normalizeDate(dateStr, targetType) {
    if (!dateStr || typeof dateStr !== 'string') return dateStr;
    
    let cleaned = dateStr.replace(/[\/\.\s]/g, '-').trim();
    let year, month, day;
    
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(cleaned)) {
      const parts = cleaned.split('-');
      year = parts[0];
      month = parts[1];
      day = parts[2];
    }
    else if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(cleaned)) {
      const parts = cleaned.split('-');
      day = parts[0];
      month = parts[1];
      year = parts[2];
    }
    else {
      return dateStr;
    }
    
    day = day.padStart(2, '0');
    month = month.padStart(2, '0');
    
    if (targetType === 'date') {
      return `${year}-${month}-${day}`;
    } else {
      return `${day}/${month}/${year}`;
    }
  }

  // Attempt to locate a parent container for the guest form fields to avoid clashes with owner/declarant details
  function getGuestFormContainer() {
    const uniqueInputs = [
      '#form_item_ngayDiDuKien', 
      'input[id*="ngayDiDuKien"]',
      'input[id*="ngaydi"]',
      'input[id*="ngay_di"]',
      '#form_item_ngayDen',
      'input[id*="ngayDen"]',
      'input[id*="ngay_den"]',
      '#form_item_lyDo',
      'input[id*="lyDo"]',
      'input[id*="ly_do"]'
    ];
    
    for (const sel of uniqueInputs) {
      try {
        const inp = document.querySelector(sel);
        if (inp && isVisible(inp)) {
          const container = inp.closest('form, .ant-form, .form-container, fieldset, main, [class*="form"]');
          if (container) return container;
          
          let parent = inp.parentElement;
          for (let i = 0; i < 3; i++) {
            if (parent && parent !== document.body) {
              parent = parent.parentElement;
            }
          }
          if (parent && parent !== document.body) return parent;
        }
      } catch (e) {}
    }
    return null;
  }

  // Locate and click the calendar cell corresponding to the formatted date to commit & close Ant Design date popups
  // Locate and click the calendar cell corresponding to the formatted date to commit & close Ant Design date popups
  async function clickCalendarCell(dateStr) {
    if (!dateStr) return false;
    
    // Split by slash, hyphen, or dot
    const parts = dateStr.split(/[\/\-\.]/);
    if (parts.length !== 3) return false;
    
    let day, month, year;
    
    // Auto-detect year position
    if (parts[0].length === 4) {
      year = parts[0];
      month = parts[1];
      day = parts[2];
    } else {
      day = parts[0];
      month = parts[1];
      year = parts[2];
    }
    
    // Exact title-based selection (only select if calendar has successfully navigated to the correct month/year)
    const dateYYYYMMDD = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const dateShort = `${year}-${parseInt(month)}-${parseInt(day)}`;
    const vietnameseFormat = `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
    
    const titleSelectors = [
      `td[title="${dateYYYYMMDD}"]`,
      `[title="${dateYYYYMMDD}"]`,
      `td[title="${dateShort}"]`,
      `[title="${dateShort}"]`,
      `td[title*="${vietnameseFormat}"]`,
      `[title*="${vietnameseFormat}"]`
    ];
    
    for (const sel of titleSelectors) {
      const cell = Array.from(document.querySelectorAll(sel))
        .filter(el => isVisible(el) && !el.closest('#cccd-ocr-panel'))[0];
      if (cell) {
        const inner = cell.querySelector('.ant-picker-cell-inner, [class*="cell-inner"]') || cell;
        inner.click();
        return true;
      }
    }
    
    return false;
  }

  // Simulated keyboard typing helper that types text character-by-character to trigger natural React/Vue key events
  async function typeTextSequentially(input, text) {
    if (!input) return;
    
    const isReadonly = input.hasAttribute('readonly');
    if (isReadonly) {
      input.removeAttribute('readonly');
    }
    
    input.focus();
    
    // Select and delete existing text in field
    try {
      input.select();
      document.execCommand('delete');
    } catch (e) {
      input.value = '';
    }
    await sleep(50);
    
    // Type character by character
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      let keyCode = char.charCodeAt(0);
      let code = `Key${char.toUpperCase()}`;
      if (char >= '0' && char <= '9') {
        code = `Digit${char}`;
      } else if (char === '/') {
        keyCode = 191;
        code = 'Slash';
      }
      
      // Dispatch key events to simulate natural keyboard input
      dispatchKey(input, char, code, keyCode);
      
      try {
        document.execCommand('insertText', false, char);
      } catch (e) {
        input.value += char;
      }
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(35); // simulated human typing speed (35ms)
    }
    
    // Sync React native state setter
    setNativeValue(input, text);
    await sleep(100);
    
    // Dispatch Enter key to commit in Ant Design
    dispatchKey(input, 'Enter', 'Enter', 13);
    await sleep(150);
    
    // Check if DatePicker calendar popup is still open, try to click cell or send Escape
    const isDate = input.id.toLowerCase().includes('ngay') || 
                   input.id.toLowerCase().includes('date') || 
                   (input.getAttribute('placeholder') || '').toLowerCase().includes('yyyy') ||
                   input.className.toLowerCase().includes('picker');
                   
    if (isDate) {
      const cellClicked = await clickCalendarCell(text);
      if (!cellClicked) {
        dispatchKey(input, 'Escape', 'Escape', 27);
      }
      await sleep(150);
    }
    
    input.dispatchEvent(new Event('blur', { bubbles: true }));
    
    if (isReadonly) {
      input.setAttribute('readonly', 'readonly');
    }
  }

  // Search input by multiple keywords and fill it (with native Date & Readonly support)
  async function fillTextInputByKeywords(keywords, value) {
    const containers = [];
    const guestContainer = getGuestFormContainer();
    if (guestContainer) {
      containers.push(guestContainer);
    }
    containers.push(document); // Fallback to document

    let input = null;

    for (const root of containers) {
      // Method 1: Find label containing keywords (no isVisible filter here to prevent styled inputs from being missed)
      const labels = Array.from(root.querySelectorAll('label')).filter(l => !l.closest('#cccd-ocr-panel'));
      for (const kw of keywords) {
        const matchLabels = labels.filter(l => matchKeyword(l.innerText, kw));
        if (matchLabels.length > 0) {
          const matchLabel = matchLabels[matchLabels.length - 1]; // Take the LAST label (guest details section)
          const forId = matchLabel.getAttribute('for');
          if (forId) {
            input = document.getElementById(forId);
          }
          if (!input) {
            const formItem = matchLabel.closest('.ant-form-item, .form-group, .form-item, tr, div[class*="group"], div[class*="item"]');
            if (formItem) {
              input = formItem.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea');
            }
          }
          if (!input) {
            const parent = matchLabel.parentElement;
            input = parent.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea');
          }
        }
        if (input) break;
      }
      if (input) break;

      // Method 2: Search placeholders/names/ids directly (no isVisible filter here to prevent styled inputs from being missed)
      const inputs = Array.from(root.querySelectorAll('input:not([type="hidden"])')).filter(i => !i.closest('#cccd-ocr-panel'));
      for (const kw of keywords) {
        const matches = inputs.filter(inp => {
          const ph = inp.getAttribute('placeholder') || '';
          const name = inp.getAttribute('name') || '';
          const id = inp.getAttribute('id') || '';
          return matchKeyword(ph, kw) || matchKeyword(name, kw) || matchKeyword(id, kw);
        });
        if (matches.length > 0) {
          input = matches[matches.length - 1]; // Take the LAST matching input
          break;
        }
      }
      if (input) break;
    }

    if (input) {
      // Close any other active inputs/dropdowns first to prevent multiple overlapping overlays
      if (document.activeElement && document.activeElement !== input) {
        try {
          dispatchKey(document.activeElement, 'Escape', 'Escape', 27);
          document.activeElement.blur();
        } catch (e) {}
        await sleep(250);
      }

      let textToInsert = value;
      const isDateField = input.type === 'date' || 
                          (input.getAttribute('placeholder') || '').toLowerCase().includes('yyyy') || 
                          input.id.toLowerCase().includes('ngay') || 
                          input.id.toLowerCase().includes('date') || 
                          (input.getAttribute('name') || '').toLowerCase().includes('date') || 
                          input.className.toLowerCase().includes('date') ||
                          input.className.toLowerCase().includes('picker');
                          
      if (isDateField) {
        textToInsert = normalizeDate(value, input.type);
      }

      // Type text character-by-character
      await typeTextSequentially(input, textToInsert);
      
      // Wait between fields to feel natural
      await sleep(200);
      return true;
    }
    return false;
  }

  // Focus and dispatch multiple events for dropdown trigger
  function clickDropdown(element) {
    if (!element) return;
    element.focus();
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    element.click();
  }

  // Check if an Ant Design Select dropdown is actually open and visible in DOM
  function isAntdDropdownOpen(selectWrapper) {
    const input = selectWrapper.querySelector('input');
    if (input && input.id) {
      const listContainer = document.getElementById(`${input.id}_list`);
      if (listContainer) {
        const dropdownParent = listContainer.closest('.ant-select-dropdown');
        if (dropdownParent && isVisible(dropdownParent) && !dropdownParent.classList.contains('ant-select-dropdown-hidden')) {
          return true;
        }
      }
    }
    return false;
  }

  // Opens Ant Design select dropdown reliably using mousedown
  async function openAntdSelect(selectWrapper) {
    if (!selectWrapper) return false;
    const selector = selectWrapper.querySelector('.ant-select-selector') || selectWrapper;
    
    // Check if already open
    if (isAntdDropdownOpen(selectWrapper)) return true;
    
    // Focus the input first if available
    const input = selectWrapper.querySelector('input');
    if (input) {
      input.focus();
      // Send ArrowDown to open the dropdown
      dispatchKey(input, 'ArrowDown', 'ArrowDown', 40);
      await sleep(150);
      
      // If ArrowDown successfully opened it, return true immediately to prevent double-toggle
      if (isAntdDropdownOpen(selectWrapper)) return true;
    }
    
    // Dispatch mousedown on the selector wrapper (crucial for Ant Design rc-select)
    selector.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    await sleep(250);
    
    if (isAntdDropdownOpen(selectWrapper)) return true;
    
    // Fallback click
    selector.click();
    await sleep(250);
    
    return isAntdDropdownOpen(selectWrapper);
  }

  // Opens dropdown for both native and custom framework components
  async function openDropdownMenu(el) {
    if (!el) return;
    
    const wrapper = el.closest('.ant-select, .el-select, .ng-select') || el;
    let isOpen = wrapper.classList.contains('ant-select-open') || 
                 wrapper.classList.contains('el-select--open') ||
                 wrapper.classList.contains('ng-select-opened') ||
                 el.getAttribute('aria-expanded') === 'true' ||
                 (el.querySelector('input') && el.querySelector('input').getAttribute('aria-expanded') === 'true');
                   
    if (isOpen) {
      return;
    }
    
    // Case 1: Ant Design Select
    const isAntd = el.closest('.ant-select') !== null;
    if (isAntd) {
      const wrapperSelect = el.closest('.ant-select');
      await openAntdSelect(wrapperSelect);
      return;
    }
    
    // Case 2: Other custom selectors
    const input = el.tagName === 'INPUT' ? el : el.querySelector('input');
    if (input) {
      input.focus();
      dispatchKey(input, 'ArrowDown', 'ArrowDown', 40);
      await sleep(150);
      isOpen = wrapper.classList.contains('ant-select-open') || 
               el.getAttribute('aria-expanded') === 'true' ||
               (input && input.getAttribute('aria-expanded') === 'true');
      if (isOpen) return;
    }
    
    const selector = el.querySelector('.el-select__caret, .ng-arrow-wrapper') || el;
    clickDropdown(selector);
    await sleep(250);
  }

  // Helper to retrieve React Fiber Node from DOM element (React 16, 17, 18 compatible)
  function getReactFiber(element) {
    if (!element) return null;
    const keys = Object.getOwnPropertyNames(element);
    const fiberKey = keys.find(key => 
      key.startsWith('__reactFiber$') || 
      key.startsWith('__reactInternalInstance$')
    );
    return fiberKey ? element[fiberKey] : null;
  }

  // Resolve option value from React Select props by matching labels or JSX children
  function resolveOptionValueFromSelectProps(selectProps, optionText) {
    if (!selectProps) return optionText;
    const normalized = optionText.trim().toLowerCase();
    const clean = cleanVietnameseAccent(normalized);
    
    // Check props.options (standard AntD Array approach)
    if (Array.isArray(selectProps.options)) {
      const found = selectProps.options.find(opt => {
        const label = String(opt.label || opt.title || '').trim().toLowerCase();
        const cleanLabel = cleanVietnameseAccent(label);
        return label === normalized || label.includes(normalized) || 
               cleanLabel === clean || cleanLabel.includes(clean);
      });
      if (found) {
        return found.value;
      }
    }
    
    // Check props.children (JSX children approach)
    if (selectProps.children) {
      const childrenArray = Array.isArray(selectProps.children) ? selectProps.children : [selectProps.children];
      for (const child of childrenArray) {
        if (child && child.props) {
          const label = String(child.props.children || child.props.label || '').trim().toLowerCase();
          const cleanLabel = cleanVietnameseAccent(label);
          if (label === normalized || label.includes(normalized) || 
              cleanLabel === clean || cleanLabel.includes(clean)) {
            return child.props.value !== undefined ? child.props.value : child.props.children;
          }
        }
      }
    }
    
    return optionText; // Fallback to raw text
  }

  // Trigger state updates directly on the Select Component's wrapper React Fiber
  function triggerReactSelectChange(selectWrapper, valueText) {
    if (!selectWrapper) return false;
    try {
      const fiber = getReactFiber(selectWrapper);
      if (!fiber) return false;
      
      let curr = fiber;
      while (curr) {
        const isCustomComponent = curr.type && typeof curr.type !== 'string';
        const props = curr.memoizedProps || curr.pendingProps;
        
        if (props && isCustomComponent) {
          if (typeof props.onChange === 'function') {
            try {
              const resolvedValue = resolveOptionValueFromSelectProps(props, valueText);
              props.onChange(resolvedValue);
              return true;
            } catch (e) {
              console.warn("Failed to call Select onChange:", e);
            }
          }
          if (typeof props.onSelect === 'function') {
            try {
              const resolvedValue = resolveOptionValueFromSelectProps(props, valueText);
              props.onSelect(resolvedValue);
              return true;
            } catch (e) {}
          }
        }
        curr = curr.return;
      }
    } catch (e) {
      console.warn("Failed to trigger React Select change:", e);
    }
    return false;
  }

  // Resolve option value for any Ant Design Select by ID and raw text
  function getAntdSelectOptionValue(inputId, text) {
    if (!text) return text;
    const input = document.getElementById(inputId);
    if (!input) return text;
    const selectWrapper = input.closest('.ant-select');
    if (!selectWrapper) return text;
    const fiber = getReactFiber(selectWrapper);
    if (!fiber) return text;
    
    let curr = fiber;
    while (curr) {
      const isCustomComponent = curr.type && typeof curr.type !== 'string';
      const props = curr.memoizedProps || curr.pendingProps;
      if (props && isCustomComponent) {
        const val = resolveOptionValueFromSelectProps(props, text);
        if (val !== undefined && val !== text) return val;
      }
      curr = curr.return;
    }
    return text;
  }

  // Recursively update fields in a nested object or array matching key mapping
  function deepUpdateValues(obj, mapping) {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) {
      return obj.map(item => deepUpdateValues(item, mapping));
    }
    const newObj = { ...obj };
    for (const key of Object.keys(newObj)) {
      const val = newObj[key];
      if (val && typeof val === 'object') {
        newObj[key] = deepUpdateValues(val, mapping);
      } else {
        const matchedKey = Object.keys(mapping).find(k => k.toLowerCase() === key.toLowerCase());
        if (matchedKey && mapping[matchedKey] !== undefined) {
          newObj[key] = mapping[matchedKey];
        }
      }
    }
    return newObj;
  }

  // Traverse the DOM to find the React Form Store starting from a specific element (bottom-up)
  function findAntdFormInstanceFromElement(element) {
    if (!element) return null;
    let currEl = element;
    while (currEl && currEl !== document.body) {
      const fiber = getReactFiber(currEl);
      if (fiber) {
        const visited = new Set();
        const queue = [fiber];
        while (queue.length > 0) {
          const curr = queue.shift();
          if (!curr || visited.has(curr)) continue;
          visited.add(curr);
          
          const props = curr.memoizedProps || curr.pendingProps;
          if (props) {
            if (props.value && typeof props.value.setFieldsValue === 'function' && typeof props.value.getFieldsValue === 'function') {
              const currentValues = props.value.getFieldsValue();
              if (currentValues && ('gioiTinh' in currentValues || 'soGiayTo' in currentValues || 'hoVaTen' in currentValues)) {
                return props.value;
              }
            }
            if (props.form && typeof props.form.setFieldsValue === 'function' && typeof props.form.getFieldsValue === 'function') {
              const currentValues = props.form.getFieldsValue();
              if (currentValues && ('gioiTinh' in currentValues || 'soGiayTo' in currentValues || 'hoVaTen' in currentValues)) {
                return props.form;
              }
            }
          }
          if (curr.child) queue.push(curr.child);
          if (curr.sibling) queue.push(curr.sibling);
          if (curr.return) queue.push(curr.return);
        }
      }
      currEl = currEl.parentElement;
    }
    return null;
  }

  // Traverse the DOM forms and locate the target React Form Store instance of Ant Design
  function findAntdFormInstance() {
    // 1. Try bottom-up search from guest fields
    const targetSelectors = [
      '#form_item_soPhong',
      'input[id*="soPhong"]',
      '#form_item_gioiTinh',
      'input[id*="gioiTinh"]',
      '#form_item_hoVaTen',
      'input[id*="hoVaTen"]'
    ];
    
    for (const selector of targetSelectors) {
      const el = document.querySelector(selector);
      if (el) {
        const instance = findAntdFormInstanceFromElement(el);
        if (instance) {
          console.log("Found Form Store bottom-up from element:", selector);
          return instance;
        }
      }
    }
    
    // 2. Fallback to top-down search
    const forms = Array.from(document.querySelectorAll('form, .ant-form'));
    
    // First pass: look for the guest form (contains guest-only fields)
    for (const formEl of forms) {
      const fiber = getReactFiber(formEl);
      if (!fiber) continue;
      
      const visited = new Set();
      const queue = [fiber];
      
      while (queue.length > 0) {
        const curr = queue.shift();
        if (!curr || visited.has(curr)) continue;
        visited.add(curr);
        
        const props = curr.memoizedProps || curr.pendingProps;
        if (props) {
          if (props.value && typeof props.value.setFieldsValue === 'function' && typeof props.value.getFieldsValue === 'function') {
            const formInstance = props.value;
            const currentValues = formInstance.getFieldsValue();
            if (currentValues && ('soPhong' in currentValues || 'ngayDiDuKien' in currentValues || 'lyDo' in currentValues || 'ngayDen' in currentValues)) {
              return formInstance;
            }
          }
          if (props.form && typeof props.form.setFieldsValue === 'function' && typeof props.form.getFieldsValue === 'function') {
            const formInstance = props.form;
            const currentValues = formInstance.getFieldsValue();
            if (currentValues && ('soPhong' in currentValues || 'ngayDiDuKien' in currentValues || 'lyDo' in currentValues || 'ngayDen' in currentValues)) {
              return formInstance;
            }
          }
        }
        
        if (curr.child) queue.push(curr.child);
        if (curr.sibling) queue.push(curr.sibling);
        if (curr.return) queue.push(curr.return);
      }
    }

    // Second pass: fallback to any form with general identity fields
    for (const formEl of forms) {
      const fiber = getReactFiber(formEl);
      if (!fiber) continue;
      
      const visited = new Set();
      const queue = [fiber];
      
      while (queue.length > 0) {
        const curr = queue.shift();
        if (!curr || visited.has(curr)) continue;
        visited.add(curr);
        
        const props = curr.memoizedProps || curr.pendingProps;
        if (props) {
          if (props.value && typeof props.value.setFieldsValue === 'function' && typeof props.value.getFieldsValue === 'function') {
            const formInstance = props.value;
            const currentValues = formInstance.getFieldsValue();
            if (currentValues && ('gioiTinh' in currentValues || 'soGiayTo' in currentValues || 'hoVaTen' in currentValues)) {
              return formInstance;
            }
          }
          if (props.form && typeof props.form.setFieldsValue === 'function' && typeof props.form.getFieldsValue === 'function') {
            const formInstance = props.form;
            const currentValues = formInstance.getFieldsValue();
            if (currentValues && ('gioiTinh' in currentValues || 'soGiayTo' in currentValues || 'hoVaTen' in currentValues)) {
              return formInstance;
            }
          }
        }
        
        if (curr.child) queue.push(curr.child);
        if (curr.sibling) queue.push(curr.sibling);
        if (curr.return) queue.push(curr.return);
      }
    }
    return null;
  }

  // Trigger click events on select options
  function clickOption(element, selectWrapper = null) {
    if (!element) return;
    const optionWrapper = element.closest('.ant-select-item-option, .el-select-dropdown__item, .ng-option, [role="option"]') || element;
    
    // Dispatch mousedown, pointerdown, and mouseup to simulate full user click
    optionWrapper.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    optionWrapper.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    optionWrapper.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    optionWrapper.click();
    
    // Safety sync: Find matching Select input and trigger React onChange directly
    try {
      const val = optionWrapper.getAttribute('data-value') || optionWrapper.innerText.trim();
      
      if (selectWrapper) {
        triggerReactSelectChange(selectWrapper, val);
      } else {
        const listContainer = element.closest('[id$="_list"]');
        if (listContainer && listContainer.id) {
          const inputId = listContainer.id.replace('_list', '');
          const input = document.getElementById(inputId);
          if (input) {
            const wrapper = input.closest('.ant-select');
            if (wrapper) {
              triggerReactSelectChange(wrapper, val);
            } else {
              triggerReactChange(input, val);
            }
          }
        }
      }
    } catch (e) {}
  }

  // Find visible select option elements based on text
  function findOptionElements(optionText, dropdownElement = null) {
    const normalizedOption = optionText.normalize("NFC").trim().toLowerCase();
    const cleanOption = cleanVietnameseAccent(normalizedOption);
    
    const selectors = [
      '.ant-select-item-option-content',
      '.ant-select-item-option',
      '.ant-select-item',
      '.el-select-dropdown__item',
      '.ng-option',
      '[role="option"]',
      '.dropdown-item',
      'li'
    ];
    
    // Always search the entire document for visible matching options first
    let candidateElements = Array.from(document.querySelectorAll(selectors.join(', ')))
      .filter(el => !el.closest('#cccd-ocr-panel') && isVisible(el));
      
    if (candidateElements.length === 0) {
      candidateElements = Array.from(document.querySelectorAll('div, span, a, td'))
        .filter(el => !el.closest('#cccd-ocr-panel') && isVisible(el));
    }
    
    let matches = candidateElements.filter(el => {
      const txt = el.innerText.normalize("NFC").trim().toLowerCase();
      return txt === normalizedOption || txt.includes(normalizedOption) || normalizedOption.includes(txt);
    });
    
    if (matches.length === 0) {
      matches = candidateElements.filter(el => {
        const txt = el.innerText.normalize("NFC").trim().toLowerCase();
        const txtClean = cleanVietnameseAccent(txt);
        return txtClean === cleanOption || txtClean.includes(cleanOption) || cleanOption.includes(txtClean);
      });
    }
    
    // Scoped fallback if no visible matches found (maybe because of animation timing where visibility is 0)
    if (matches.length === 0 && dropdownElement) {
      const input = dropdownElement.querySelector('input') || 
                    (dropdownElement.tagName === 'INPUT' ? dropdownElement : null);
      if (input && input.id) {
        const listContainer = document.getElementById(`${input.id}_list`);
        if (listContainer) {
          let scopedElements = Array.from(listContainer.querySelectorAll(selectors.join(', ')))
            .filter(el => !el.closest('#cccd-ocr-panel'));
          if (scopedElements.length === 0) {
            scopedElements = Array.from(listContainer.querySelectorAll('div, span, a, td'))
              .filter(el => !el.closest('#cccd-ocr-panel'));
          }
          
          matches = scopedElements.filter(el => {
            const txt = el.innerText.normalize("NFC").trim().toLowerCase();
            return txt === normalizedOption || txt.includes(normalizedOption) || normalizedOption.includes(txt);
          });
          
          if (matches.length === 0) {
            matches = scopedElements.filter(el => {
              const txt = el.innerText.normalize("NFC").trim().toLowerCase();
              const txtClean = cleanVietnameseAccent(txt);
              return txtClean === cleanOption || txtClean.includes(cleanOption) || cleanOption.includes(txtClean);
            });
          }
        }
      }
    }
    if (matches.length === 0) {
      console.warn(`[Autofill Select] findOptionElements found 0 matches for target text: "${optionText}". Active dropdown diagnostic information:`);
      const activeDropdowns = Array.from(document.querySelectorAll('.ant-select-dropdown, .el-select-dropdown, .ng-dropdown-panel'))
        .filter(el => isVisible(el));
      console.log(`[Autofill Select] Active visible dropdowns count:`, activeDropdowns.length);
      activeDropdowns.forEach((dr, idx) => {
        console.log(`[Autofill Select] Dropdown #${idx} innerText: "${dr.innerText}"`);
        console.log(`[Autofill Select] Dropdown #${idx} HTML:`, dr.outerHTML);
      });
    }
    
    return matches;
  }

  // Helper to trigger React internal onChange handler directly if standard events are ignored
  function triggerReactChange(element, value) {
    if (!element) return false;
    try {
      const fiber = getReactFiber(element);
      if (!fiber) return false;
      
      const isCustomSelect = element.closest('.ant-select, .el-select, .ng-select') !== null;
      
      let curr = fiber;
      while (curr) {
        const props = curr.memoizedProps || curr.pendingProps;
        const isCustomComponent = curr.type && typeof curr.type !== 'string';
        
        if (props) {
          // For custom select dropdowns, bypass native host input/textarea/div onChange
          if (isCustomSelect && !isCustomComponent) {
            curr = curr.return;
            continue;
          }
          
          if (typeof props.onChange === 'function') {
            try {
              props.onChange(value);
              return true;
            } catch (e) {
              try {
                // Construct a fake React change event
                props.onChange({
                  target: element,
                  currentTarget: element,
                  value: value,
                  preventDefault: () => {},
                  stopPropagation: () => {}
                });
                return true;
              } catch (err) {
                try {
                  props.onChange(value);
                  return true;
                } catch (err2) {}
              }
            }
          }
          if (typeof props.onSelect === 'function') {
            try {
              props.onSelect(value);
              return true;
            } catch (e) {}
          }
        }
        curr = curr.return;
      }
    } catch (e) {
      console.warn("Failed to trigger React change directly:", e);
    }
    return false;
  }

  // Native value setter bypass to update framework states (React, Vue, etc.)
  function setNativeValue(input, value) {
    if (!input) return;
    try {
      const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      const prototypeOf = Object.getPrototypeOf(input);
      const prototypeValueSetter = Object.getOwnPropertyDescriptor(prototypeOf, "value")?.set;
      
      if (valueSetter && valueSetter !== prototypeValueSetter) {
        prototypeValueSetter.call(input, value);
      } else if (valueSetter) {
        valueSetter.call(input, value);
      } else {
        input.value = value;
      }
    } catch (e) {
      input.value = value;
    }
    
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    
    // Attempt React direct trigger
    triggerReactChange(input, value);
  }

  // Dispatch key event with overridden read-only keyCode and which properties (crucial for React & Ant Design)
  function dispatchKey(element, key, code, keyCode) {
    if (!element) return;
    const events = ['keydown', 'keypress', 'keyup'];
    for (const type of events) {
      try {
        const event = new KeyboardEvent(type, {
          bubbles: true,
          cancelable: true,
          key: key,
          code: code
        });
        Object.defineProperty(event, 'keyCode', { value: keyCode, writable: false });
        Object.defineProperty(event, 'which', { value: keyCode, writable: false });
        element.dispatchEvent(event);
      } catch (e) {}
    }
  }

  // Simulated keyboard typing helper for input/select (removes readonly, focuses, inserts text, triggers change and Enter keypress)
  function typeIntoInput(input, text) {
    if (!input) return;
    const isReadonly = input.hasAttribute('readonly');
    if (isReadonly) {
      input.removeAttribute('readonly');
    }
    try {
      input.focus();
      input.select();
      document.execCommand('insertText', false, text);
    } catch (e) {}
    
    setNativeValue(input, text);
    
    // Dispatch Enter key event to select item in Ant Design
    dispatchKey(input, 'Enter', 'Enter', 13);
    
    input.dispatchEvent(new Event('blur', { bubbles: true }));
    
    if (isReadonly) {
      input.setAttribute('readonly', 'readonly');
    }
  }

  // Check if custom dropdown value is visually populated
  function isDropdownValueSelected(dropdownElement, optionText) {
    if (!dropdownElement) return false;
    const selectionItem = dropdownElement.querySelector('.ant-select-selection-item, .ant-select-selection-item-content, .el-select__tags, [class*="selection-item"]');
    if (selectionItem) {
      const text = selectionItem.innerText.trim().toLowerCase();
      const opt = optionText.trim().toLowerCase();
      return text === opt || text.includes(opt) || opt.includes(text);
    }
    
    // Do NOT check input.value for Ant Design select because it only represents search query text, not the selected value!
    const isAntd = dropdownElement.closest('.ant-select') !== null;
    if (!isAntd) {
      const input = dropdownElement.querySelector('input');
      if (input) {
        const text = input.value.trim().toLowerCase();
        const opt = optionText.trim().toLowerCase();
        return text === opt || text.includes(opt) || opt.includes(text);
      }
    }
    return false;
  }

  // Search dropdown trigger, open it, find matching string and click
  async function selectDropdownByKeywords(keywords, optionText) {
    if (!optionText) return false;
    
    // Map simplified lodging reason labels to real portal options
    let targetOptionText = optionText;
    const lowerText = optionText.toLowerCase();
    if (lowerText.includes('công tác')) {
      targetOptionText = 'lao động';
    } else if (lowerText.includes('thăm thân')) {
      targetOptionText = 'thăm thân';
    } else if (lowerText.includes('du lịch')) {
      targetOptionText = 'du lịch';
    }

    const containers = [];
    const guestContainer = getGuestFormContainer();
    if (guestContainer) {
      containers.push(guestContainer);
    }
    containers.push(document); // Fallback to document

    let dropdownElement = null;

    for (const root of containers) {
      // Method 1: Find label containing keywords (no isVisible filter here to prevent styled elements from being missed)
      const labels = Array.from(root.querySelectorAll('label, span, .ant-form-item-label, div[class*="label"]')).filter(l => !l.closest('#cccd-ocr-panel'));
      for (const kw of keywords) {
        const matchLabels = labels.filter(l => matchKeyword(l.innerText, kw));
        if (matchLabels.length > 0) {
          console.log(`[Autofill] Method 1 matched labels for "${kw}":`, matchLabels);
          // Iterate backwards from the last match to find the first valid dropdown element
          for (let i = matchLabels.length - 1; i >= 0; i--) {
            const matchLabel = matchLabels[i];
            const forId = matchLabel.getAttribute('for');
            if (forId) {
              dropdownElement = document.getElementById(forId);
            }
            if (!dropdownElement) {
              const formItem = matchLabel.closest('.ant-form-item, .form-group, .form-item, tr, div[class*="group"], div[class*="item"]');
              if (formItem) {
                dropdownElement = formItem.querySelector('select, input, [role="combobox"], .el-select, .ng-select, .select2, div[class*="select"], .ant-select');
              }
            }
            if (!dropdownElement) {
              const parent = matchLabel.parentElement;
              dropdownElement = parent.querySelector('select, input, [role="combobox"], .el-select, .ng-select, .select2, div[class*="select"], .ant-select');
            }
            if (dropdownElement) {
              console.log(`[Autofill] Method 1 resolved dropdownElement:`, dropdownElement);
              break;
            }
          }
        }
        if (dropdownElement) break;
      }
      if (dropdownElement) break;

      // Method 2: Search placeholders or attributes directly (no isVisible filter here to prevent styled elements from being missed)
      const inputs = Array.from(root.querySelectorAll('input, div[role="combobox"], div[class*="select"], .ant-select'))
        .filter(i => !i.closest('#cccd-ocr-panel'));
      for (const kw of keywords) {
        const matches = inputs.filter(inp => {
          const id = inp.getAttribute('id') || '';
          const ph = inp.getAttribute('placeholder') || '';
          const name = inp.getAttribute('name') || '';
          const aria = inp.getAttribute('aria-label') || '';
          const cls = inp.className || '';
          return matchKeyword(id, kw) || matchKeyword(ph, kw) || matchKeyword(name, kw) || matchKeyword(aria, kw) || matchKeyword(cls, kw);
        });
        if (matches.length > 0) {
          dropdownElement = matches[matches.length - 1]; // Take the LAST matching input
          console.log(`[Autofill] Method 2 resolved dropdownElement for "${kw}":`, dropdownElement);
          break;
        }
      }
      if (dropdownElement) break;
      
      // Method 3: Search inner text of select wrappers directly (no isVisible filter here to prevent styled elements from being missed)
      const dropdowns = Array.from(root.querySelectorAll('.ant-select, .el-select, .ng-select, [role="combobox"], select'))
        .filter(el => !el.closest('#cccd-ocr-panel'));
      for (const kw of keywords) {
        const matches = dropdowns.filter(el => matchKeyword(el.innerText, kw));
        if (matches.length > 0) {
          dropdownElement = matches[matches.length - 1]; // Take the LAST matching dropdown
          console.log(`[Autofill] Method 3 resolved dropdownElement for "${kw}":`, dropdownElement);
          break;
        }
      }
      if (dropdownElement) break;
    }

    if (!dropdownElement) {
      console.warn(`[Autofill] Failed to resolve dropdownElement for keywords:`, keywords);
      return false;
    }

    // Close any other active inputs/dropdowns first to prevent multiple overlapping overlays
    if (document.activeElement && document.activeElement !== document.body) {
      const selectWrapper = dropdownElement.closest('.ant-select, .el-select, .ng-select') || dropdownElement;
      if (!selectWrapper.contains(document.activeElement)) {
        try {
          dispatchKey(document.activeElement, 'Escape', 'Escape', 27);
          document.activeElement.blur();
        } catch (e) {}
        await sleep(250);
      }
    }

    // Case A: Native HTML select
    if (dropdownElement.tagName === 'SELECT') {
      const options = Array.from(dropdownElement.options);
      
      if (targetOptionText === '[FIRST_OPTION]') {
        if (options.length > 1) {
          dropdownElement.value = options[1].value;
          dropdownElement.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
        return false;
      }

      const matchingOption = options.find(opt => {
        const txt = opt.text.trim().toLowerCase();
        const val = opt.value.trim().toLowerCase();
        return txt.includes(targetOptionText.toLowerCase()) || val === targetOptionText.toLowerCase();
      });

      if (matchingOption) {
        dropdownElement.value = matchingOption.value;
        dropdownElement.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      return false;
    }

    // Case B: Custom Dropdown Component (Ant Design, Element UI, ng-select, etc.)
    try {
      console.log(`[Autofill Select] Starting Case B for option: "${targetOptionText}"`);
      const selectFirst = targetOptionText === '[FIRST_OPTION]';
      const selectWrapper = dropdownElement.closest('.ant-select, .el-select, .ng-select') || dropdownElement;
      
      const input = dropdownElement.querySelector('input') || 
                    (dropdownElement.tagName === 'INPUT' ? dropdownElement : null);

      console.log(`[Autofill Select] selectWrapper found:`, selectWrapper);
      console.log(`[Autofill Select] input found:`, input);

      // 1. Open the dropdown menu to load options into DOM
      console.log(`[Autofill Select] Calling openDropdownMenu...`);
      await openDropdownMenu(dropdownElement);
      await sleep(350); // Wait for the dropdown options list to render
      
      // 2. Find and click option element in DOM (using scoped, non-visible-restricted search!)
      console.log(`[Autofill Select] Scanning for option: "${targetOptionText}"`);
      let elements = findOptionElements(targetOptionText, dropdownElement);
      console.log(`[Autofill Select] Found matches count:`, elements.length);
      if (elements.length === 0) {
        console.log(`[Autofill Select] 0 matches found. Attempting fallback click selector...`);
        const selector = selectWrapper.querySelector('.ant-select-selector') || selectWrapper;
        selector.click();
        await sleep(350);
        elements = findOptionElements(targetOptionText, dropdownElement);
        console.log(`[Autofill Select] Found matches count after fallback click:`, elements.length);
      }
      
      if (elements.length > 0) {
        const optionEl = elements[0];
        console.log(`[Autofill Select] Matches found! Clicking option element:`, optionEl);
        clickOption(optionEl, selectWrapper);
        await sleep(150);
        if (input) {
          console.log(`[Autofill Select] Focused input and dispatching Enter to commit selection`);
          input.focus();
          dispatchKey(input, 'Enter', 'Enter', 13);
        }
        await sleep(250); // Wait for selection to commit and dropdown to close
        console.log(`[Autofill Select] Selection committed successfully in Step 2!`);
        return true;
      }
      
      // 3. Fallback: Keyboard typing simulation
      if (input && !selectFirst) {
        console.log(`[Autofill Select] Step 2 failed. Entering Step 3 (typing simulation)...`);
        const isReadonly = input.hasAttribute('readonly');
        if (isReadonly) {
          input.removeAttribute('readonly');
        }
        
        input.focus();
        // Select and delete existing text in field
        try {
          input.select();
          document.execCommand('delete');
        } catch (e) {
          input.value = '';
        }
        await sleep(50);
        
        // Type character by character to filter options
        console.log(`[Autofill Select] Typing text sequentially...`);
        for (let i = 0; i < targetOptionText.length; i++) {
          const char = targetOptionText[i];
          try {
            document.execCommand('insertText', false, char);
          } catch (e) {
            input.value += char;
          }
          input.dispatchEvent(new Event('input', { bubbles: true }));
          await sleep(35);
        }
        
        setNativeValue(input, targetOptionText);
        await sleep(250); // Wait for options list to filter
        
        // Find filtered option
        console.log(`[Autofill Select] Scanning for option after typing...`);
        elements = findOptionElements(targetOptionText, dropdownElement);
        console.log(`[Autofill Select] Matches found after typing:`, elements.length);
        if (elements.length > 0) {
          const optionEl = elements[0];
          console.log(`[Autofill Select] Clicking option element:`, optionEl);
          clickOption(optionEl, selectWrapper);
          await sleep(150);
          if (input) {
            console.log(`[Autofill Select] Dispatching Enter key...`);
            input.focus();
            dispatchKey(input, 'Enter', 'Enter', 13);
          }
          await sleep(250);
          if (isReadonly) {
            input.setAttribute('readonly', 'readonly');
          }
          console.log(`[Autofill Select] Selection committed successfully in Step 3!`);
          return true;
        }
        
        // Deep fallback: Dispatch Enter on input
        console.log(`[Autofill Select] Step 3 failed. Dispatching deep Enter & Escape...`);
        dispatchKey(input, 'Enter', 'Enter', 13);
        await sleep(200);
        dispatchKey(input, 'Escape', 'Escape', 27);
        await sleep(150);
        
        if (isReadonly) {
          input.setAttribute('readonly', 'readonly');
        }
        
        const selected = isDropdownValueSelected(dropdownElement, targetOptionText);
        console.log(`[Autofill Select] Check if dropdown is selected:`, selected);
        if (selected) {
          return true;
        }
      }
      
      // 4. Last-resort fallback for AntD Select: trigger React state directly
      if (selectWrapper.classList.contains('ant-select') && !selectFirst) {
        console.log(`[Autofill Select] Step 3 failed. Entering Step 4 (last-resort React state change)...`);
        const success = triggerReactSelectChange(selectWrapper, targetOptionText);
        console.log(`[Autofill Select] React state change result:`, success);
        if (success) {
          if (input) {
            dispatchKey(input, 'Escape', 'Escape', 27);
            input.dispatchEvent(new Event('blur', { bubbles: true }));
          }
          await sleep(150);
          return true;
        }
      }
      
      console.warn(`[Autofill Select] All steps failed to select option "${targetOptionText}". Closing dropdown...`);
      // Close dropdown by clicking body if still open
      document.body.click();
      await sleep(150);
      return false;
    } catch (e) {
      console.error("[Autofill Select] Dropdown selection failed with exception:", e);
      try {
        document.body.click();
      } catch (_) {}
      return false;
    }
  }

  // Clean Vietnamese diacritics for fuzzy string search
  function cleanVietnameseAccent(str) {
    if (!str) return '';
    str = str.normalize("NFC");
    str = str.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a");
    str = str.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e");
    str = str.replace(/ì|í|ị|ỉ|ĩ/g, "i");
    str = str.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o");
    str = str.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u");
    str = str.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y");
    str = str.replace(/đ/g, "d");
    return str;
  }

  // Init
  initUI();
})();
