import api from './axios';

export const updateMyProfile = async (payload) => {
  const body =
    typeof payload === 'string'
      ? { display_name: payload }
      : payload;

  const response = await api.patch('/auth/me', body);
  return response.data;
};