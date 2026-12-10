import axios from 'axios';

export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 125_000,
  headers: { 'Content-Type': 'application/json' }
});
