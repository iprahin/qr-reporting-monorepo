import { Injectable } from '@nestjs/common';
import axios from 'axios';

type TelegramSendMessageResponse = {
	ok: boolean;
	result?: {
		message_id?: number;
	};
	description?: string;
};

@Injectable()
export class TelegramService {
	async sendMessage(chatId: string, text: string): Promise<number | null> {
		const botToken = process.env.TELEGRAM_BOT_TOKEN;

		if (!botToken) {
			throw new Error('TELEGRAM_BOT_TOKEN is not defined');
		}

		if (!chatId) {
			throw new Error('Telegram chat id is not defined');
		}

		const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

		const response = await axios.post<TelegramSendMessageResponse>(url, {
			chat_id: chatId,
			text,
		});

		if (!response.data.ok) {
			throw new Error(response.data.description ?? 'Telegram request failed');
		}

		return response.data.result?.message_id ?? null;
	}

	getFallbackChatId(): string | null {
		return process.env.TELEGRAM_DEFAULT_CHAT_ID ?? null;
	}
}
