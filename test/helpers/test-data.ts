import { PrismaClient } from '../../generated/prisma/client';
import { v7 as uuidv7 } from 'uuid';

export async function createOwnerWithVehicle(prisma: PrismaClient) {
	const owner = await prisma.owner.create({
		data: {
			id: uuidv7(),
			fullName: 'Test Owner',
			phone: '+10000000000',
			telegramChatId: '100000001',
			isActive: true,
		},
	});

	const vehicle = await prisma.vehicle.create({
		data: {
			id: uuidv7(),
			ownerId: owner.id,
			typeCode: 1,
			title: 'Test Car',
			plateNumber: `TEST-${Date.now()}`,
			isActive: true,
		},
	});

	return {
		owner,
		vehicle,
	};
}
