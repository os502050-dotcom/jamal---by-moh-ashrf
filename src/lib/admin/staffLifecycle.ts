import { logActivity } from '../../firebase';
import { StaffMember, User } from '../../types';
import { deleteProfilePhoto } from '../storage/profilePhotoUpload';
import { terminateStaffViaApi } from '../finance/staffPayments';

export async function terminateStaffMember(options: {
  organizationId: string;
  staff: StaffMember;
  user: User;
}): Promise<{ removedPayments: number; removedBudgetEntries: number }> {
  const { staff, user } = options;
  const result = await terminateStaffViaApi(staff.id);

  if (result.photoStoragePath) {
    await deleteProfilePhoto(result.photoStoragePath);
  } else if (staff.photoStoragePath) {
    await deleteProfilePhoto(staff.photoStoragePath);
  }

  await logActivity(
    user.uid,
    'إنهاء تعيين موظف',
    `تم حذف الموظف ${staff.name} مع ${result.removedPayments} مدفوعات و${result.removedBudgetEntries} قيود ميزانية مرتبطة`
  );

  return {
    removedPayments: result.removedPayments,
    removedBudgetEntries: result.removedBudgetEntries
  };
}
