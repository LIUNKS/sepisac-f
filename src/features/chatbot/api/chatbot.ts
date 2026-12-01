import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@/lib/axios';
import type { ChatbotRequestDTO, ChatbotResponseDTO } from '../types';

export const askChatbot = async (payload: ChatbotRequestDTO): Promise<ChatbotResponseDTO> => {
    const { data } = await apiClient.post<ChatbotResponseDTO>('/chatbot/ask', payload, {
        timeout: 25000,
    });
    return data;
};

export const useAskChatbot = () => {
    return useMutation({
        mutationFn: askChatbot,
    });
};
