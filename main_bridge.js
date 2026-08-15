(function() {
  console.log("[Autofill Main Bridge] Main world script initialized");
  
  function getReactFiber(element) {
    if (!element) return null;
    const keys = Object.getOwnPropertyNames(element);
    const fiberKey = keys.find(key => 
      key.startsWith('__reactFiber$') || 
      key.startsWith('__reactInternalInstance$')
    );
    return fiberKey ? element[fiberKey] : null;
  }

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

    if (name.length === 3) {
      return name.toUpperCase();
    }
    return name;
  }

  function getCountryNamesByCode(code) {
    if (!code) return [];
    const upperCode = code.toUpperCase();
    const map = {
      'VNM': ['Việt Nam', 'vnm', 'vietnam'],
      'USA': ['Mỹ', 'Hoa Kỳ', 'usa', 'united states', 'america'],
      'GBR': ['Anh', 'Vương quốc Anh', 'gbr', 'united kingdom', 'uk'],
      'KOR': ['Hàn Quốc', 'korea', 'nam triều tiên', 'kor'],
      'JPN': ['Nhật Bản', 'japan', 'jpn'],
      'CHN': ['Trung Quốc', 'china', 'chn'],
      'FRA': ['Pháp', 'france', 'fra'],
      'D': ['Đức', 'germany', 'deu', 'd'],
      'RUS': ['Nga', 'russia', 'rus'],
      'SGP': ['Singapore', 'sgp'],
      'THA': ['Thái Lan', 'thailand', 'tha'],
      'LAO': ['Lào', 'laos', 'lao'],
      'KHM': ['Campuchia', 'cambodia', 'khm'],
      'AUS': ['Úc', 'Australia', 'aus'],
      'CAN': ['Canada', 'can'],
      'TWN': ['Đài Loan', 'taiwan', 'twn'],
      'HKG': ['Hồng Kông', 'hong kong', 'hkg'],
      'ITA': ['Ý', 'Italy', 'ita'],
      'ESP': ['Tây Ban Nha', 'spain', 'esp'],
      'CHE': ['Thụy Sĩ', 'switzerland', 'che'],
      'SWE': ['Thụy Điển', 'sweden', 'swe'],
      'NLD': ['Hà Lan', 'netherlands', 'nld'],
      'BEL': ['Bỉ', 'belgium', 'bel'],
      'IND': ['Ấn Độ', 'india', 'ind'],
      'MYS': ['Malaysia', 'mys'],
      'PHL': ['Philippines', 'phl'],
      'IDN': ['Indonesia', 'idn'],
      'MMR': ['Myanmar', 'mmr'],
      'NZL': ['New Zealand', 'nzl', 'tân tây lân', 'niu di lân']
    };
    return map[upperCode] || [code];
  }

  function getOptionElementValue(optElement) {
    const fiber = getReactFiber(optElement);
    if (fiber) {
      let curr = fiber;
      while (curr) {
        const props = curr.memoizedProps || curr.pendingProps;
        if (props && props.value !== undefined) {
          return props.value;
        }
        curr = curr.return;
      }
    }
    return null;
  }

  function resolveOptionValueFromSelectProps(selectProps, optionText) {
    if (!selectProps) return optionText;
    const normalized = optionText.trim().toLowerCase();
    const clean = cleanVietnameseAccent(normalized);

    if (Array.isArray(selectProps.options)) {
      let found = selectProps.options.find(opt => {
        const label = String(opt.label || opt.title || '').trim().toLowerCase();
        const cleanLabel = cleanVietnameseAccent(label);
        const value = String(opt.value || '').trim().toLowerCase();
        return label === normalized || cleanLabel === clean || value === normalized;
      });
      if (!found) {
        found = selectProps.options.find(opt => {
          const label = String(opt.label || opt.title || '').trim().toLowerCase();
          const cleanLabel = cleanVietnameseAccent(label);
          const value = String(opt.value || '').trim().toLowerCase();
          return label.includes(normalized) || cleanLabel.includes(clean) || value.includes(normalized);
        });
      }
      if (found) return found.value;
    }

    if (selectProps.children) {
      const childrenArray = Array.isArray(selectProps.children) ? selectProps.children : [selectProps.children];
      // Pass 1: Exact matches
      for (const child of childrenArray) {
        if (child && child.props) {
          const label = String(child.props.children || child.props.label || '').trim().toLowerCase();
          const cleanLabel = cleanVietnameseAccent(label);
          const value = String(child.props.value || '').trim().toLowerCase();
          if (label === normalized || cleanLabel === clean || value === normalized) {
            return child.props.value !== undefined ? child.props.value : child.props.children;
          }
        }
      }
      // Pass 2: Substring matches
      for (const child of childrenArray) {
        if (child && child.props) {
          const label = String(child.props.children || child.props.label || '').trim().toLowerCase();
          const cleanLabel = cleanVietnameseAccent(label);
          const value = String(child.props.value || '').trim().toLowerCase();
          if (label.includes(normalized) || cleanLabel.includes(clean) || value.includes(normalized)) {
            return child.props.value !== undefined ? child.props.value : child.props.children;
          }
        }
      }
    }
    return optionText;
  }

  function mapDropdownValue(fieldName, optionText) {
    if (!optionText) return optionText;
    const normalized = optionText.trim().toLowerCase();
    const clean = cleanVietnameseAccent(normalized);
    
    if (fieldName === 'gioiTinh') {
      if (clean.includes('nam')) return 'Nam';
      if (clean.includes('nu')) return 'Nữ';
    }
    
    if (fieldName === 'lyDo' || fieldName === 'lyDoCuTru') {
      if (clean.includes('du lich')) return 'Du lịch, nghỉ dưỡng';
      if (clean.includes('tham than')) return 'Thăm thân nhân';
      if (clean.includes('cong tac') || clean.includes('lao dong') || clean.includes('lam viec')) return 'Lao động, làm việc';
      if (clean.includes('hoc tap')) return 'Học tập';
      if (clean.includes('khac')) return 'Khác';
    }

    if (fieldName === 'quocTich' || fieldName === 'nationality') {
      return getCountryISOCode(optionText);
    }
    
    return optionText;
  }

  function findAntdFormInstanceFromElement(element) {
    if (!element) return null;
    console.log("[Autofill Main Bridge] Resolving Form Store bottom-up from element:", element);
    let currEl = element;
    const visited = new Set();
    while (currEl && currEl !== document.body) {
      let fiber = getReactFiber(currEl);
      while (fiber) {
        const targets = ['memoizedProps', 'pendingProps', 'stateNode', 'memoizedState'];
        for (const target of targets) {
          try {
            const obj = fiber[target];
            if (obj && typeof obj === 'object' && !visited.has(obj)) {
              visited.add(obj);
              if (typeof obj.setFieldsValue === 'function' && typeof obj.getFieldsValue === 'function') {
                console.log(`[Autofill Main Bridge] Found form store directly at fiber.${target}:`, obj);
                return obj;
              }
              for (const key of ['value', 'form', 'props', '_currentValue', 'current']) {
                const sub = obj[key];
                if (sub && typeof sub === 'object' && !visited.has(sub)) {
                  visited.add(sub);
                  if (typeof sub.setFieldsValue === 'function' && typeof sub.getFieldsValue === 'function') {
                    console.log(`[Autofill Main Bridge] Found form store at fiber.${target}.${key}:`, sub);
                    return sub;
                  }
                }
              }
            }
          } catch (e) {}
        }
        fiber = fiber.return;
      }
      currEl = currEl.parentElement;
    }
    return null;
  }

  function findAntdFormInstance() {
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
        if (instance) return instance;
      }
    }
    
    const forms = Array.from(document.querySelectorAll('form, .ant-form'));
    for (const formEl of forms) {
      const hasGuestFields = formEl.querySelector('#form_item_soPhong, input[id*="soPhong"], #form_item_gioiTinh, input[id*="gioiTinh"]');
      if (hasGuestFields) {
        console.log("[Autofill Main Bridge] Found guest fields inside form element. Traversing bottom-up...");
        const instance = findAntdFormInstanceFromElement(hasGuestFields);
        if (instance) return instance;
      }
    }
    return null;
  }

  function findFieldNamePath(element, keyName) {
    let curr = getReactFiber(element);
    while (curr) {
      const props = curr.memoizedProps || curr.pendingProps;
      if (props && props.name !== undefined) {
        if (typeof props.name === 'string') {
          if (props.name.toLowerCase() === keyName.toLowerCase()) {
            return [props.name];
          }
        } else if (Array.isArray(props.name)) {
          const lastPart = props.name[props.name.length - 1];
          if (typeof lastPart === 'string' && lastPart.toLowerCase() === keyName.toLowerCase()) {
            return props.name;
          }
        }
      }
      curr = curr.return;
    }
    return null;
  }

  async function fillSelectFieldInMainWorld(inputIdOrSelector, optionText, keyName) {
    console.log(`[Autofill Select Main] Starting fill for ${keyName} with option: ${optionText}`);
    
    let input = document.getElementById(inputIdOrSelector);
    if (!input && typeof inputIdOrSelector === 'string') {
      input = document.querySelector(inputIdOrSelector);
    }
    if (!input) {
      console.warn(`[Autofill Select Main] Input element not found for query: ${inputIdOrSelector}`);
      return false;
    }
    
    const selectWrapper = input.closest('.ant-select, .el-select, .ng-select') || input.parentElement;
    if (!selectWrapper) {
      console.warn(`[Autofill Select Main] Closest wrapper not found for input`);
      return false;
    }
    
    const isAntd = selectWrapper.classList.contains('ant-select');
    const formInstance = isAntd ? findAntdFormInstanceFromElement(input) : null;
    if (isAntd && !formInstance) {
      console.warn(`[Autofill Select Main] AntD Form Store not found bottom-up, continuing with React Props and DOM click...`);
    }
    
    const namePath = formInstance ? (findFieldNamePath(input, keyName) || findFieldNamePath(selectWrapper, keyName)) : null;
    if (namePath) {
      console.log(`[Autofill Select Main] Resolved NamePath for ${keyName}:`, namePath);
    }
    
    // Resolve internal option value
    let resolvedValue = mapDropdownValue(keyName, optionText);
    const fiber = getReactFiber(selectWrapper);
    if (fiber) {
      let curr = fiber;
      while (curr) {
        const isCustomComponent = curr.type && typeof curr.type !== 'string';
        const props = curr.memoizedProps || curr.pendingProps;
        if (props && isCustomComponent) {
          const val = resolveOptionValueFromSelectProps(props, resolvedValue);
          if (val !== undefined && val !== resolvedValue) {
            resolvedValue = val;
            console.log(`[Autofill Select Main] Resolved option value from React props: ${optionText} -> ${resolvedValue}`);
            break;
          }
        }
        curr = curr.return;
      }
    }
    
    let isSuccessful = false;
    
    // 1. Update Form Store (source of truth)
    if (formInstance && namePath) {
      try {
        console.log(`[Autofill Select Main] Setting Form Store field ${JSON.stringify(namePath)} to:`, resolvedValue);
        formInstance.setFields([{ name: namePath, value: resolvedValue }]);
        isSuccessful = true;
      } catch (err) {
        console.warn(`[Autofill Select Main] Failed to set field value in Form Store:`, err);
      }
    }
    
    // 2. Trigger Select Component props onChange/onSelect directly
    if (fiber) {
      let curr = fiber;
      while (curr) {
        const isCustomComponent = curr.type && typeof curr.type !== 'string';
        const props = curr.memoizedProps || curr.pendingProps;
        if (props && isCustomComponent) {
          let triggered = false;
          if (typeof props.onChange === 'function') {
            try {
              console.log(`[Autofill Select Main] Triggering props.onChange with:`, resolvedValue);
              props.onChange(resolvedValue);
              triggered = true;
              isSuccessful = true;
            } catch (e) {
              console.warn(`[Autofill Select Main] Direct onChange trigger failed:`, e);
            }
          }
          if (typeof props.onSelect === 'function') {
            try {
              console.log(`[Autofill Select Main] Triggering props.onSelect with:`, resolvedValue);
              props.onSelect(resolvedValue);
              triggered = true;
              isSuccessful = true;
            } catch (e) {}
          }
          if (triggered) break;
        }
        curr = curr.return;
      }
    }
    
    // 3. DOM Simulation: Open dropdown and click option in native context
    try {
      const selector = selectWrapper.querySelector('.ant-select-selector, .el-input__inner, .el-input') || selectWrapper;
      console.log(`[Autofill Select Main] Clicking select wrapper to open dropdown...`);
      selector.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
      selector.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      selector.click();
      
      // Wait for dropdown to render in body portal
      await new Promise(resolve => setTimeout(resolve, 250));
      
      // typing simulation if select is searchable
      const isSearchable = input && input.tagName === 'INPUT' && !input.readOnly && !input.disabled;
      if (isSearchable) {
        let searchQuery = optionText;
        if (keyName === 'quocTich' || keyName === 'nationality') {
          const names = getCountryNamesByCode(optionText);
          if (names && names.length > 0) {
            searchQuery = names[0];
          }
        }
        console.log(`[Autofill Select Main] Dropdown is searchable. Typing query to filter options: "${searchQuery}"`);
        input.focus();
        input.value = '';
        try {
          document.execCommand('insertText', false, searchQuery);
        } catch (e) {
          input.value = searchQuery;
        }
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      
      const dropdowns = Array.from(document.querySelectorAll('.ant-select-dropdown, .el-select-dropdown, .custom-options-list'))
        .filter(el => {
          if (!el) return false;
          const isHidden = el.classList.contains('ant-select-dropdown-hidden') || 
                           el.style.display === 'none' || 
                           window.getComputedStyle(el).display === 'none' ||
                           window.getComputedStyle(el).visibility === 'hidden';
          if (isHidden) return false;
          return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
        });
      console.log(`[Autofill Select Main] Visible dropdowns found:`, dropdowns.length);
      
      let optionClicked = false;
      for (const dropdown of dropdowns) {
        const options = Array.from(dropdown.querySelectorAll('.ant-select-item-option, .el-select-dropdown__item, [role="option"], li'));
        console.log(`[Autofill Select Main] Options count inside dropdown:`, options.length);
        
        const allowedNames = getCountryNamesByCode(optionText);
        let match = options.find(opt => {
          const text = opt.innerText.trim().toLowerCase();
          const cleanText = cleanVietnameseAccent(text);
          
          const optVal = String(getOptionElementValue(opt) || '').trim().toLowerCase();
          if (optVal === optionText.trim().toLowerCase()) return true;
 
          return allowedNames.some(name => {
            const target = name.trim().toLowerCase();
            const cleanTarget = cleanVietnameseAccent(target);
            return text === target || cleanText === cleanTarget;
          });
        });
        
        if (!match) {
          match = options.find(opt => {
            const text = opt.innerText.trim().toLowerCase();
            const cleanText = cleanVietnameseAccent(text);
            
            return allowedNames.some(name => {
              const target = name.trim().toLowerCase();
              const cleanTarget = cleanVietnameseAccent(target);
              return text.includes(target) || target.includes(text) ||
                     cleanText.includes(cleanTarget) || cleanTarget.includes(cleanText);
            });
          });
        }
        
        if (match) {
          console.log(`[Autofill Select Main] Match option found! Clicking option:`, match.innerText);
          const optionWrapper = match.closest('.ant-select-item-option, .el-select-dropdown__item') || match;
          optionWrapper.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
          optionWrapper.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
          optionWrapper.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
          optionWrapper.click();
          optionClicked = true;
          isSuccessful = true;
          break;
        }
      }
      
      if (!optionClicked) {
        console.warn(`[Autofill Select Main] Could not find option in visible dropdowns. Trying smart keyboard fallback...`);
        input.focus();
        input.value = optionText;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(resolve => setTimeout(resolve, 150));
        
        input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40 }));
        await new Promise(resolve => setTimeout(resolve, 100));
        input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13, which: 13 }));
        await new Promise(resolve => setTimeout(resolve, 100));
        isSuccessful = true;
      }
    } catch (domErr) {
      console.warn(`[Autofill Select Main] DOM click simulation failed:`, domErr);
    }
    
    // 4. Force Form validation to update UI validation state
    if (formInstance && namePath) {
      try {
        console.log(`[Autofill Select Main] Triggering form validation for NamePath:`, namePath);
        if (typeof formInstance.validateFields === 'function') {
          formInstance.validateFields([namePath]);
        }
      } catch (valErr) {
        console.warn(`[Autofill Select Main] Form validation failed:`, valErr);
      }
    }
    
    try {
      input.dispatchEvent(new Event('blur', { bubbles: true }));
    } catch (e) {}
    
    return isSuccessful;
  }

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

  window.addEventListener('cccd-fill-form-request', async function(e) {
    const data = e.detail;
    console.log("[Autofill Main Bridge] Received fill request in MAIN world:", data);
    try {
      const formInstance = findAntdFormInstance();
      let fillSuccess = false;
      
      if (formInstance) {
        console.log("[Autofill Main Bridge] Found AntD form instance in MAIN world:", formInstance);
        
        let formattedCheckin = '';
        let formattedCheckout = '';
        if (data.checkin_date) {
          const checkinObj = new Date(data.checkin_date);
          const year = checkinObj.getFullYear();
          const month = String(checkinObj.getMonth() + 1).padStart(2, '0');
          const day = String(checkinObj.getDate()).padStart(2, '0');
          formattedCheckin = `${day}/${month}/${year}`;
          
          const checkoutObj = new Date(data.checkin_date);
          checkoutObj.setDate(checkoutObj.getDate() + data.stay_days);
          const depYear = checkoutObj.getFullYear();
          const depMonth = String(checkoutObj.getMonth() + 1).padStart(2, '0');
          const depDay = String(checkoutObj.getDate()).padStart(2, '0');
          formattedCheckout = `${depDay}/${depMonth}/${depYear}`;
        }
        
        // Exclude select fields (gioiTinh, lyDo, quocTich) from standard form setFieldsValue mapping.
        // They are handled exclusively by fillSelectFieldInMainWorld.
        const currentFields = formInstance.getFieldsValue();
        const keyMapping = {
          soGiayTo: data.id_number,
          soHoChieu: data.id_number,
          hoVaTen: data.full_name,
          ngaySinh: data.birth_date,
          soDienThoai: data.phone,
          soPhong: data.room_num,
          diaChiChiTiet: data.street_address,
          ngayDen: formattedCheckin,
          ngayDenCoSo: formattedCheckin,
          ngayDiDuKien: formattedCheckout
        };
        
        const updatedFields = deepUpdateValues(currentFields, keyMapping);
        console.log("[Autofill Main Bridge] Setting text fields values in MAIN world:", updatedFields);
        formInstance.setFieldsValue(updatedFields);
        
        if (typeof formInstance.validateFields === 'function') {
          try {
            formInstance.validateFields(['soGiayTo', 'soHoChieu', 'hoVaTen', 'ngaySinh', 'soPhong', 'ngayDen', 'ngayDenCoSo', 'ngayDiDuKien']);
          } catch (e) {}
        }
        
        // Secondary reinforcement: directly call the new 4-layer dropdown filler function for select inputs
        console.log("[Autofill Main Bridge] Filling select fields using 4-layer sync mechanism...");
        const genderFilled = await fillSelectFieldInMainWorld('input[id*="gioiTinh"]', data.gender, 'gioiTinh');
        
        const nationalityFilled = await fillSelectFieldInMainWorld('input[id*="quocTich"]', data.nationality, 'quocTich') ||
                                  await fillSelectFieldInMainWorld('input[id*="nationality"]', data.nationality, 'nationality');
        
        const stayReasonFilled = await fillSelectFieldInMainWorld('input[id*="lyDoCuTru"]', data.stay_reason, 'lyDoCuTru') || 
                                  await fillSelectFieldInMainWorld('input[id*="lyDo"]', data.stay_reason, 'lyDo') ||
                                  await fillSelectFieldInMainWorld('input[id*="ly_do"]', data.stay_reason, 'lyDo');
        
        fillSuccess = true;
      } else {
        console.warn("[Autofill Main Bridge] No AntD form instance found in MAIN world");
      }
      
      window.dispatchEvent(new CustomEvent('cccd-fill-form-response', {
        detail: { success: fillSuccess }
      }));
      return;
    } catch (err) {
      console.error("[Autofill Main Bridge] Filling error in MAIN world:", err);
    }
    window.dispatchEvent(new CustomEvent('cccd-fill-form-response', {
        detail: { success: false }
      }));
    });

  window.addEventListener('cccd-fill-dropdowns-request', async function(e) {
    const data = e.detail;
    console.log("[Autofill Main Bridge] Received dropdown-only fill request in MAIN world:", data);
    try {
      const genderFilled = await fillSelectFieldInMainWorld('input[id*="gioiTinh"]', data.gender, 'gioiTinh');
      
      const nationalityFilled = await fillSelectFieldInMainWorld('input[id*="quocTich"]', data.nationality, 'quocTich') ||
                                await fillSelectFieldInMainWorld('input[id*="nationality"]', data.nationality, 'nationality');
      
      const stayReasonFilled = await fillSelectFieldInMainWorld('input[id*="lyDoCuTru"]', data.stay_reason, 'lyDoCuTru') || 
                                await fillSelectFieldInMainWorld('input[id*="lyDo"]', data.stay_reason, 'lyDo') ||
                                await fillSelectFieldInMainWorld('input[id*="ly_do"]', data.stay_reason, 'lyDo');
      
      window.dispatchEvent(new CustomEvent('cccd-fill-dropdowns-response', {
        detail: { success: genderFilled || stayReasonFilled || nationalityFilled }
      }));
      return;
    } catch (err) {
      console.error("[Autofill Main Bridge] Dropdown-only filling error in MAIN world:", err);
    }
    window.dispatchEvent(new CustomEvent('cccd-fill-dropdowns-response', {
      detail: { success: false }
    }));
  });
})();
