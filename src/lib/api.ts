export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'حدث خطأ أثناء الاتصال بالخادم.');
  }
  return data as T;
}

export async function uploadProductImageFile(
  file: File,
  token: string
): Promise<{ imageUrl: string }> {
  const formData = new FormData();
  formData.append('image', file);

  const res = await fetch('/api/admin/uploads/product-image', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'تعذر رفع الصورة.');
  }
  return data as { imageUrl: string };
}

export async function uploadStaffAvatarFile(
  file: File,
  token: string
): Promise<{ imageUrl: string }> {
  const formData = new FormData();
  formData.append('image', file);

  const res = await fetch('/api/auth/me/avatar', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'تعذر رفع الصورة الشخصية.');
  }
  return data as { imageUrl: string };
}
