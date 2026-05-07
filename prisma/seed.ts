import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { v7 as uuidv7 } from 'uuid';
import { PrismaClient } from '../generated/prisma/client';

const adapter = new PrismaPg({
	connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const VEHICLE_TYPE = {
	CAR: 1,
	MOTORCYCLE: 2,
	SCOOTER: 3,
} as const;

const owners = [
	{
		fullName: 'Alex Morgan',
		phone: '+10000000001',
		telegramChatId: null,
	},
	{
		fullName: 'Emma Clark',
		phone: '+10000000002',
		telegramChatId: null,
	},
	{
		fullName: 'Noah Turner',
		phone: '+10000000003',
		telegramChatId: null,
	},
	{
		fullName: 'Olivia Scott',
		phone: '+10000000004',
		telegramChatId: null,
	},
	{
		fullName: 'Liam Walker',
		phone: '+10000000005',
		telegramChatId: null,
	},
	{
		fullName: 'Sophia Harris',
		phone: '+10000000006',
		telegramChatId: null,
	},
	{
		fullName: 'Mason Young',
		phone: '+10000000007',
		telegramChatId: null,
	},
	{
		fullName: 'Ava King',
		phone: '+10000000008',
		telegramChatId: null,
	},
	{
		fullName: 'Ethan Wright',
		phone: '+10000000009',
		telegramChatId: null,
	},
	{
		fullName: 'Mia Green',
		phone: '+10000000010',
		telegramChatId: null,
	},
];

const vehicleTemplates = [
	{ typeCode: VEHICLE_TYPE.CAR, title: 'Toyota Camry' },
	{ typeCode: VEHICLE_TYPE.CAR, title: 'Honda Civic' },
	{ typeCode: VEHICLE_TYPE.CAR, title: 'Ford Focus' },
	{ typeCode: VEHICLE_TYPE.CAR, title: 'Volkswagen Golf' },
	{ typeCode: VEHICLE_TYPE.CAR, title: 'Hyundai Elantra' },
	{ typeCode: VEHICLE_TYPE.MOTORCYCLE, title: 'Yamaha MT-07' },
	{ typeCode: VEHICLE_TYPE.MOTORCYCLE, title: 'Honda CB500F' },
	{ typeCode: VEHICLE_TYPE.MOTORCYCLE, title: 'Kawasaki Ninja 400' },
	{ typeCode: VEHICLE_TYPE.SCOOTER, title: 'Honda PCX' },
	{ typeCode: VEHICLE_TYPE.SCOOTER, title: 'Yamaha NMAX' },
];

function pickVehicleTemplate(index: number) {
	return vehicleTemplates[index % vehicleTemplates.length];
}

function createPlateNumber(ownerIndex: number, vehicleIndex: number): string {
	const ownerPart = String(ownerIndex + 1).padStart(2, '0');
	const vehiclePart = String(vehicleIndex + 1).padStart(2, '0');

	return `QR-${ownerPart}-${vehiclePart}`;
}

function getVehicleCount(ownerIndex: number): number {
	const counts = [5, 6, 7, 8, 9, 10, 5, 6, 7, 8];

	return counts[ownerIndex];
}

async function main() {
	await prisma.notificationDelivery.deleteMany();
	await prisma.processedEvent.deleteMany();
	await prisma.outboxEvent.deleteMany();
	await prisma.report.deleteMany();
	await prisma.vehicle.deleteMany();
	await prisma.owner.deleteMany();

	for (let ownerIndex = 0; ownerIndex < owners.length; ownerIndex++) {
		const ownerData = owners[ownerIndex];

		const owner = await prisma.owner.create({
			data: {
				id: uuidv7(),
				fullName: ownerData.fullName,
				phone: ownerData.phone,
				telegramChatId: ownerData.telegramChatId,
				isActive: true,
			},
		});

		const vehicleCount = getVehicleCount(ownerIndex);

		for (let vehicleIndex = 0; vehicleIndex < vehicleCount; vehicleIndex++) {
			const template = pickVehicleTemplate(ownerIndex + vehicleIndex);

			await prisma.vehicle.create({
				data: {
					id: uuidv7(),
					ownerId: owner.id,
					typeCode: template.typeCode,
					title: template.title,
					plateNumber: createPlateNumber(ownerIndex, vehicleIndex),
					isActive: true,
				},
			});
		}
	}

	const ownerCount = await prisma.owner.count();
	const vehicleCount = await prisma.vehicle.count();
	const reportCount = await prisma.report.count();

	console.log('Seed completed');
	console.log(`Owners: ${ownerCount}`);
	console.log(`Vehicles: ${vehicleCount}`);
	console.log(`Reports: ${reportCount}`);

	const firstVehicle = await prisma.vehicle.findFirst({
		select: {
			id: true,
			title: true,
			plateNumber: true,
			owner: {
				select: {
					fullName: true,
				},
			},
		},
		orderBy: {
			createdAt: 'asc',
		},
	});

	console.log('First vehicle for API test:');
	console.log(firstVehicle);
}

main()
	.catch((error) => {
		console.error('Seed failed');
		console.error(error);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
