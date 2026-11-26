import api from './axios';

export const getAdminDashboard = async () => {
  const response = await api.get('/admin/dashboard');
  return response.data;
};

export const updateAdminUserRole = async (userId, role) => {
  const response = await api.patch(`/admin/users/${userId}/role`, { role });
  return response.data;
};

export const updateAdminGameStatus = async (gameId, status) => {
  const response = await api.patch(`/admin/games/${gameId}/status`, { status });
  return response.data;
};

export const deleteAdminGame = async (gameId) => {
  const response = await api.delete(`/admin/games/${gameId}`);
  return response.data;
};

export const createAdminCategory = async (name) => {
  const response = await api.post('/admin/categories', { name });
  return response.data;
};

export const deleteAdminCategory = async (categoryId) => {
  const response = await api.delete(`/admin/categories/${categoryId}`);
  return response.data;
};