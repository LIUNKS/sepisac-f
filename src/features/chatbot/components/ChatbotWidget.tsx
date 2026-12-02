import { useState, useRef, useEffect, useMemo, Fragment, type FormEvent, type ReactNode } from 'react';
import {
    MessageSquare,
    Bot,
    Send,
    X,
    RotateCcw,
    Sparkles,
    Loader2,
    Maximize2,
    Minimize2,
    RefreshCw,
} from 'lucide-react';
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
        '¡Hola! Soy el asistente de **SEPI S.A.C.** Puedo responder consultas sobre tus datos y el uso de la plataforma (proyectos, cotizaciones, facturación, inventario o maquinaria según tu rol).',
    timestamp: '',
});

const renderInlineMarkdown = (text: string): ReactNode[] => {
    const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
    return tokens.map((token, idx) => {
        if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
            return (
                <strong key={idx} className="font-semibold text-foreground">
                    {token.slice(2, -2)}
                </strong>
            );
        }
        if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
            return (
                <code
                    key={idx}
                    className="px-1 py-0.5 rounded bg-secondary text-foreground font-mono text-[11px] border border-border/60"
                >
                    {token.slice(1, -1)}
                </code>
            );
        }
        if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
            return (
                <em key={idx} className="italic">
                    {token.slice(1, -1)}
                </em>
            );
        }
        return <Fragment key={idx}>{token}</Fragment>;
    });
};

const isTableRow = (line: string): boolean => {
    const trimmed = line.trim();
    return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2;
};

const isTableSeparator = (line: string): boolean =>
    /^\|[\s:|-]+\|$/.test(line.trim());

const splitTableCells = (line: string): string[] =>
    line
        .trim()
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());

const renderAssistantMarkdown = (content: string): ReactNode => {
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    const blocks: ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
        const rawLine = lines[i];
        const trimmed = rawLine.trim();

        if (!trimmed) {
            i += 1;
            continue;
        }

        // Markdown Table block
        if (isTableRow(trimmed) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
            const headers = splitTableCells(trimmed);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && isTableRow(lines[i])) {
                if (!isTableSeparator(lines[i])) {
                    rows.push(splitTableCells(lines[i]));
                }
                i += 1;
            }
            blocks.push(
                <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-lg border border-border bg-background/70">
                    <table className="w-full text-[11px] border-collapse">
                        <thead>
                            <tr className="bg-secondary/70 border-b border-border text-left">
                                {headers.map((h, hIdx) => (
                                    <th key={hIdx} className="px-2.5 py-1.5 font-semibold text-foreground whitespace-nowrap">
                                        {renderInlineMarkdown(h)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, rIdx) => (
                                <tr key={rIdx} className="border-b border-border/50 last:border-0 odd:bg-background/30">
                                    {headers.map((_, cIdx) => (
                                        <td key={cIdx} className="px-2.5 py-1.5 align-top">
                                            {renderInlineMarkdown(row[cIdx] ?? '')}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
            continue;
        }

        // Heading
        const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
            blocks.push(
                <p key={`h-${i}`} className="font-bold text-foreground text-xs mt-1.5 mb-0.5">
                    {renderInlineMarkdown(headingMatch[2])}
                </p>
            );
            i += 1;
            continue;
        }

        // Unordered list
        if (/^[-*•]\s+/.test(trimmed)) {
            const items: string[] = [];
            while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
                items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
                i += 1;
            }
            blocks.push(
                <ul key={`ul-${i}`} className="my-1.5 space-y-1.5 pl-4 list-disc marker:text-primary">
                    {items.map((item, idx) => (
                        <li key={idx} className="leading-relaxed">
                            {renderInlineMarkdown(item)}
                        </li>
                    ))}
                </ul>
            );
            continue;
        }

        // Ordered list
        if (/^\d+\.\s+/.test(trimmed)) {
            const items: string[] = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
                i += 1;
            }
            blocks.push(
                <ol key={`ol-${i}`} className="my-1.5 space-y-1.5 pl-4 list-decimal marker:text-primary marker:font-semibold">
                    {items.map((item, idx) => (
                        <li key={idx} className="leading-relaxed">
                            {renderInlineMarkdown(item)}
                        </li>
                    ))}
                </ol>
            );
            continue;
        }

        // Paragraph (group consecutive regular lines)
        const paraLines: string[] = [];
        while (
            i < lines.length &&
            lines[i].trim() !== '' &&
            !/^[-*•]\s+/.test(lines[i].trim()) &&
            !/^\d+\.\s+/.test(lines[i].trim()) &&
            !/^#{1,4}\s+/.test(lines[i].trim()) &&
            !(isTableRow(lines[i]) && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
        ) {
            paraLines.push(lines[i].trim());
            i += 1;
        }
        blocks.push(
            <p key={`p-${i}`} className="leading-relaxed">
                {paraLines.map((line, lIdx) => (
                    <Fragment key={lIdx}>
                        {lIdx > 0 && <br />}
                        {renderInlineMarkdown(line)}
                    </Fragment>
                ))}
            </p>
        );
    }

    return <div className="space-y-1.5">{blocks}</div>;
};

const buildCleanHistory = (msgs: ChatMessage[]): ChatbotHistoryItem[] => {
    const clean: ChatbotHistoryItem[] = [];
    for (let i = 0; i < msgs.length; i += 1) {
        const curr = msgs[i];
        if (curr.id === 'welcome' || curr.isError) {
            continue;
        }
        // Skip a user message whose immediate reply failed with an error
        if (curr.role === 'user' && msgs[i + 1]?.isError) {
            continue;
        }
        clean.push({ role: curr.role, content: curr.content });
    }
    return clean.slice(-6);
};

export const ChatbotWidget = () => {
    const { user, hasRole } = useAuthStore();
    const [isOpen, setIsOpen] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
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

    const sendChatTurn = async (trimmed: string, baseMessages: ChatMessage[]) => {
        const history = buildCleanHistory(baseMessages);

        const userMsg: ChatMessage = {
            id: nextMessageId('u'),
            role: 'user',
            content: trimmed,
            timestamp: '',
        };

        setMessages([...baseMessages, userMsg]);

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
                retryText: trimmed,
            };
            setMessages((prev) => [...prev, errorMsg]);
        }
    };

    const handleSend = async (rawText?: string) => {
        const trimmed = (rawText ?? input).trim();
        if (!trimmed || isPending) return;
        if (!rawText) {
            setInput('');
        }
        await sendChatTurn(trimmed, messages);
    };

    const handleRetry = async (errorId: string, retryText: string) => {
        if (isPending || !retryText) return;
        const errIndex = messages.findIndex((m) => m.id === errorId);
        let filtered = messages;
        if (errIndex >= 0) {
            const removeStart = errIndex > 0 && messages[errIndex - 1]?.role === 'user' ? errIndex - 1 : errIndex;
            filtered = [...messages.slice(0, removeStart), ...messages.slice(errIndex + 1)];
        }
        await sendChatTurn(retryText, filtered);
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
                <Card
                    className={cn(
                        'w-[calc(100vw-2rem)] flex flex-col shadow-2xl border-border bg-card overflow-hidden transition-all duration-200',
                        isExpanded
                            ? 'sm:w-[580px] h-[76vh] max-h-[760px]'
                            : 'sm:w-[420px] h-[550px] max-h-[82vh]'
                    )}
                >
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
                                className="hidden sm:inline-flex w-7 h-7 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                                title={isExpanded ? 'Contraer ventana' : 'Ampliar ventana'}
                                onClick={() => setIsExpanded((prev) => !prev)}
                            >
                                {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                            </Button>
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
                                        'rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs',
                                        msg.role === 'user'
                                            ? 'max-w-[85%] bg-primary text-primary-foreground rounded-br-sm whitespace-pre-wrap leading-relaxed'
                                            : msg.isError
                                                ? 'max-w-[90%] bg-destructive/10 text-destructive border border-destructive/20 rounded-bl-sm leading-relaxed'
                                                : 'max-w-[92%] bg-card text-foreground border border-border rounded-bl-sm'
                                    )}
                                >
                                    {msg.role === 'user' ? (
                                        msg.content
                                    ) : msg.isError ? (
                                        <div className="space-y-2">
                                            <p>{msg.content}</p>
                                            {msg.retryText && (
                                                <button
                                                    type="button"
                                                    disabled={isPending}
                                                    onClick={() => void handleRetry(msg.id, msg.retryText!)}
                                                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md bg-background text-foreground border border-border hover:bg-secondary transition-colors disabled:opacity-50"
                                                >
                                                    <RefreshCw className="w-3 h-3" />
                                                    <span>Reintentar consulta</span>
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        renderAssistantMarkdown(msg.content)
                                    )}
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
