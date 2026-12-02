export interface ChatbotHistoryItem {
    role: 'user' | 'assistant';
    content: string;
}

export interface ChatbotRequestDTO {
    message: string;
    companyId?: string;
    history?: ChatbotHistoryItem[];
}

export interface ChatbotResponseDTO {
    reply: string;
    model: string;
    timestamp: string;
    scopeModules: string[];
}

export interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
    isError?: boolean;
    retryText?: string;
}
