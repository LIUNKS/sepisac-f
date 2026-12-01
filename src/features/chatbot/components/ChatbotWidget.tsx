import { useState, useRef, useEffect, useMemo, type FormEvent } from 'react';
import { MessageSquare, Bot, Send, X, RotateCcw, Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/app/store/useAuthStore';
import { useAskChatbot } from '../api/chatbot';
import type { ChatMessage, ChatbotHistoryItem } from '../types';

let messageSequence = 0;

const nextMessageId = (prefix: string): string => {
    messageSequence += 1;
    return `${prefix}-${messageSequence}`;
};

const createWelcomeMessage = (): ChatMessage => ({
    id: 'welcome',
    role: 'assistant',
    content:
        '¡Hola! Soy el asistente de SEPI S.A.C. Puedo responder consultas únicamente sobre tus datos y el funcionamiento de la plataforma (proyectos, cotizaciones, facturación, inventario o maquinaria según tu rol).',
    timestamp: '',
});

export const ChatbotWidget = () => {
    const { user, hasRole } = useAuthStore();
    const [isOpen, setIsOpen] = useState(false);
    const [input, setInput] = useState('');
    const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage()]);
    const scrollRef = useRef<HTMLDivElement | null>(null);

    const { mutateAsync: sendQuestion, isPending } = useAskChatbot();

    const quickPrompts = useMemo(() => {
        const prompts: string[] = ['¿Qué proyectos están en proceso?'];
        if (hasRole(['SUPERADMIN', 'ADMIN_EMPRESA', 'GERENCIA', 'CONTADOR'])) {
            prompts.push('¿Cuánto saldo hay por cobrar?');
        }
        if (hasRole(['SUPERADMIN', 'ADMIN_EMPRESA', 'GERENCIA', 'ALMACEN'])) {
            prompts.push('¿Qué ítems tienen stock crítico?');
        }
        prompts.push('¿Cómo funciona la facturación automática?');
        return prompts;
    }, [hasRole]);

    useEffect(() => {
        if (isOpen && scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isOpen, isPending]);

    const handleSend = async (rawText?: string) => {
        const trimmed = (rawText ?? input).trim();
        if (!trimmed || isPending) return;

        const history: ChatbotHistoryItem[] = messages
            .filter((m) => m.id !== 'welcome' && !m.isError)
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content }));

        const userMsg: ChatMessage = {
            id: nextMessageId('u'),
            role: 'user',
            content: trimmed,
            timestamp: '',
        };

        setMessages((prev) => [...prev, userMsg]);
        if (!rawText) {
            setInput('');
        }

        try {
            const response = await sendQuestion({
                message: trimmed,
                companyId: user?.companyId || undefined,
                history,
            });

            const botMsg: ChatMessage = {
                id: nextMessageId('a'),
                role: 'assistant',
                content: response.reply,
                timestamp: response.timestamp || '',
            };
            setMessages((prev) => [...prev, botMsg]);
        } catch (error: unknown) {
            const axiosMessage =
                typeof error === 'object' &&
                error !== null &&
                'response' in error &&
                typeof (error as { response?: { data?: { message?: string } } }).response?.data?.message === 'string'
                    ? (error as { response?: { data?: { message?: string } } }).response?.data?.message
                    : undefined;

            const errorMsg: ChatMessage = {
                id: nextMessageId('e'),
                role: 'assistant',
                content: axiosMessage || 'No se pudo obtener respuesta del asistente en este momento.',
                timestamp: '',
                isError: true,
            };
            setMessages((prev) => [...prev, errorMsg]);
        }
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        void handleSend();
    };

    const handleReset = () => {
        setMessages([createWelcomeMessage()]);
        setInput('');
    };

    return (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
            {isOpen && (
                <Card className="w-[calc(100vw-2rem)] sm:w-[390px] h-[520px] max-h-[80vh] flex flex-col shadow-2xl border-border bg-card overflow-hidden">
                    {/* Header */}
                    <div className="px-4 py-3 border-b border-border bg-primary text-primary-foreground flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-primary-foreground/15 flex items-center justify-center shrink-0">
                                <Bot className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <h3 className="text-sm font-bold leading-none truncate">Asistente SEPISAC</h3>
                                    <Badge
                                        variant="secondary"
                                        className="text-[10px] px-1.5 py-0 h-4 bg-primary-foreground/20 text-primary-foreground border-0"
                                    >
                                        Solo SEPI
                                    </Badge>
                                </div>
                                <p className="text-[11px] opacity-85 truncate mt-0.5">
                                    Consultas sobre tus datos y módulos
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="w-7 h-7 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                                title="Nueva conversación"
                                onClick={handleReset}
                                disabled={isPending}
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="w-7 h-7 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                                title="Cerrar asistente"
                                onClick={() => setIsOpen(false)}
                            >
                                <X className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>

                    {/* Messages */}
                    <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-secondary/20">
                        {messages.map((msg) => (
                            <div
                                key={msg.id}
                                className={cn('flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}
                            >
                                <div
                                    className={cn(
                                        'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-2xs',
                                        msg.role === 'user'
                                            ? 'bg-primary text-primary-foreground rounded-br-sm'
                                            : msg.isError
                                                ? 'bg-destructive/10 text-destructive border border-destructive/20 rounded-bl-sm'
                                                : 'bg-card text-foreground border border-border rounded-bl-sm'
                                    )}
                                >
                                    {msg.content}
                                </div>
                            </div>
                        ))}

                        {isPending && (
                            <div className="flex items-start">
                                <div className="bg-card border border-border rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                                    <span>Consultando datos de SEPI S.A.C...</span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Quick Prompts */}
                    {messages.length <= 2 && (
                        <div className="px-3 py-2 border-t border-border/60 bg-background/60 flex flex-wrap gap-1.5 shrink-0">
                            {quickPrompts.map((prompt) => (
                                <button
                                    key={prompt}
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => void handleSend(prompt)}
                                    className="text-[11px] px-2.5 py-1 rounded-full bg-secondary hover:bg-primary/10 hover:text-primary text-muted-foreground border border-border transition-colors flex items-center gap-1 disabled:opacity-50"
                                >
                                    <Sparkles className="w-3 h-3 text-primary shrink-0" />
                                    <span>{prompt}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Input */}
                    <form onSubmit={handleSubmit} className="p-3 border-t border-border bg-card flex items-center gap-2 shrink-0">
                        <Input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Pregunta sobre proyectos, facturas, stock..."
                            maxLength={1000}
                            disabled={isPending}
                            className="h-9 text-xs bg-background"
                        />
                        <Button
                            type="submit"
                            size="icon"
                            className="h-9 w-9 shrink-0"
                            disabled={!input.trim() || isPending}
                            title="Enviar consulta"
                        >
                            <Send className="w-4 h-4" />
                        </Button>
                    </form>
                </Card>
            )}

            <Button
                type="button"
                size="lg"
                onClick={() => setIsOpen((prev) => !prev)}
                className="rounded-full h-12 px-4 shadow-lg gap-2 font-semibold"
                aria-label="Abrir asistente virtual de SEPI S.A.C."
            >
                {isOpen ? (
                    <>
                        <X className="w-5 h-5" />
                        <span className="text-xs sm:text-sm">Cerrar</span>
                    </>
                ) : (
                    <>
                        <MessageSquare className="w-5 h-5" />
                        <span className="text-xs sm:text-sm">Asistente SEPI</span>
                    </>
                )}
            </Button>
        </div>
    );
};
