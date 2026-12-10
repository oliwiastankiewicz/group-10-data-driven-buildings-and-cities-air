import axios from 'axios';
import { apiClient } from './client';
import type { ChatRequest, ChatResponse } from './contracts';

export class ChatRequestError extends Error {
  constructor(public readonly unavailable: boolean) {
    super(unavailable
      ? 'Chat is unavailable right now. Your message is saved; please try again.'
      : 'Your message could not be sent. Please try again.');
  }
}

export async function sendChatMessage(request: ChatRequest): Promise<ChatResponse> {
  try {
    const { data } = await apiClient.post<ChatResponse>('/chat', request);
    if (typeof data.reply !== 'string' || !data.reply.trim() ||
        data.session_id !== request.session_id || typeof data.demo_data !== 'boolean') {
      throw new ChatRequestError(true);
    }
    return data;
  } catch (error) {
    if (error instanceof ChatRequestError) throw error;
    throw new ChatRequestError(axios.isAxiosError(error) &&
      (!error.response || [404, 502, 503, 504].includes(error.response.status)));
  }
}
