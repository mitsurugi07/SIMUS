import { callApi } from './api';
import { User } from '../types';

export const authService = {
  login: (username: string, password: string) =>
    callApi<{ token: string; user: User }>('login', { username, password }, { skipAuth: true }),

  logout: () => callApi<{ logged_out: boolean }>('logout'),

  getCurrentUser: () => callApi<User>('getCurrentUser'),

  changePassword: (old_password: string, new_password: string) =>
    callApi<{ updated: boolean }>('changePassword', { old_password, new_password }),

  getUsers: () => callApi<User[]>('getUsers'),

  createUser: (payload: {
    username: string;
    password: string;
    full_name: string;
    role: string;
    santri_id?: string;
    foto_url?: string;
  }) => callApi<User>('createUser', payload),

  updateUser: (payload: Partial<User> & { user_id: string; password?: string }) =>
    callApi<User>('updateUser', payload),

  updateOwnProfile: (payload: { full_name?: string; foto_url?: string }) =>
    callApi<User>('updateOwnProfile', payload),

  deactivateUser: (user_id: string) =>
    callApi<User>('deactivateUser', { user_id }),
};
