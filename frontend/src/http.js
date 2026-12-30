function parseBody(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function httpError(status, data) {
  return Object.assign(new Error(`Request failed with status ${status}`), { response: { status, data } });
}

const unreachable = 'Could not reach the server. Check the connection and retry.';

async function request(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (cause) {
    throw new Error(unreachable, { cause });
  }
  const data = parseBody(await response.text());
  if (!response.ok) throw httpError(response.status, data);
  return data;
}

export const getJson = (url) => request(url);

export const postJson = (url, body) => request(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const deleteJson = (url) => request(url, { method: 'DELETE' });

/** Sends a form with XMLHttpRequest, because fetch does not report upload progress. */
export function uploadForm(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const upload = new XMLHttpRequest();
    upload.upload.onprogress = onProgress;
    upload.onload = () => {
      const data = parseBody(upload.responseText);
      if (upload.status >= 200 && upload.status < 300) resolve(data);
      else reject(httpError(upload.status, data));
    };
    upload.onerror = () => reject(new Error(unreachable));
    upload.onabort = () => reject(new Error('The upload was stopped.'));
    upload.open('POST', url);
    upload.send(formData);
  });
}
