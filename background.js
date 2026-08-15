// Background Service Worker for CCCD OCR & Auto-Fill

chrome.runtime.onInstalled.addListener(() => {
  console.log("CCCD OCR & Auto-Fill Cổng Lưu Trú extension installed successfully.");
});

// Listen to messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'performOCR') {
    // Perform the API call in background context to bypass host page CSP/CORS restrictions
    callGeminiAPI(message.base64Image, message.mimeType, message.apiKey)
      .then(result => {
        sendResponse({ success: true, data: result });
      })
      .catch(err => {
        console.error("OCR API error in background:", err);
        sendResponse({ success: false, error: err.message });
      });
    
    return true; // Essential: indicates async response
  }
  
  if (message.action === 'fetchTemplate') {
    fetch(encodeURI(chrome.runtime.getURL('danh sách mẫu/Danh_Sach_Mau_VN.xlsx')))
      .then(response => response.arrayBuffer())
      .then(buffer => {
        const base64 = arrayBufferToBase64(buffer);
        sendResponse({ success: true, base64: base64 });
      })
      .catch(err => {
        console.error("Fetch template error in background:", err);
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }
});

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Routine to make request to Google Generative Language API
async function callGeminiAPI(base64Image, mimeType, apiKey) {
  const prompt = `Trích xuất thông tin từ ảnh chụp mặt trước thẻ Căn cước công dân (CCCD) Việt Nam hoặc trang thông tin Hộ chiếu (Passport) trong hình ảnh này. Trả về kết quả dưới dạng JSON có cấu trúc chính xác như sau, không được chứa các ký tự markdown như \`\`\`json ở ngoài:
{
  "document_type": "chỉ trả về 'CCCD' hoặc 'Passport'",
  "id_number": "số CCCD (12 chữ số) hoặc số hộ chiếu (chữ và số, ví dụ AB123456)",
  "full_name": "họ và tên viết hoa hoàn toàn, ví dụ NGUYỄN VĂN A hoặc JOHN SMITH",
  "birth_date": "ngày sinh định dạng DD/MM/YYYY, ví dụ 15/08/1995",
  "gender": "chỉ trả về 'Nam' hoặc 'Nữ'",
  "nationality": "quốc tịch. Nếu là CCCD thì ghi 'Việt Nam'. Nếu là Passport thì bắt buộc ghi mã quốc gia 3 chữ số ISO 3166-1 alpha-3 đại diện cho quốc tịch đó, ví dụ: USA, GBR, KOR, JPN, RUS, FRA, DEU, AUS, CAN, etc. (không ghi tên quốc gia đầy đủ, chỉ ghi mã 3 ký tự)",
  "hometown": "quê quán ghi trên thẻ CCCD (bỏ trống nếu là Passport)",
  "residence": "nơi thường trú ghi trên thẻ CCCD (bỏ trống nếu là Passport)",
  "province": "tách riêng tên tỉnh hoặc thành phố từ nơi thường trú CCCD (bỏ trống nếu là Passport). Sửa viết tắt (ví dụ TP.HCM thành Thành phố Hồ Chí Minh, BR-VT thành Bà Rịa - Vũng Tàu)",
  "district": "tách riêng tên quận hoặc huyện từ nơi thường trú CCCD (bỏ trống nếu là Passport)",
  "ward": "tách riêng tên phường hoặc xã từ nơi thường trú CCCD (bỏ trống nếu là Passport)",
  "street_address": "địa chỉ chi tiết gồm số nhà, đường, thôn xóm từ nơi thường trú CCCD (bỏ trống nếu là Passport)"
}

Chú ý quan trọng:
1. Hãy tự động nhận dạng loại tài liệu là CCCD hay Passport và ghi vào trường 'document_type'.
2. Sửa các lỗi nhận diện chữ do chụp mờ hoặc nghiêng bằng cách kiểm tra ngữ nghĩa tiếng Việt/tiếng Anh hợp lý (ví dụ: họ tên có cấu trúc rõ ràng).
3. Không trả về bất kỳ văn bản nào khác ngoài chuỗi JSON thuần túy.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: base64Image
              }
            }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google API Error (Status ${response.status}): ${errorBody}`);
  }

  const resData = await response.json();
  let jsonText = resData.candidates[0].content.parts[0].text;
  
  // Strip code block markers if Gemini returned them
  jsonText = jsonText.replace(/^\s*```json/i, '').replace(/```\s*$/, '').trim();
  
  // Parse and return the object
  return JSON.parse(jsonText);
}
