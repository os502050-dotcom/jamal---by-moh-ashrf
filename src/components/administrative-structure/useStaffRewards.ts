import { useState, useEffect } from 'react';
import type { StaffMember } from './types';

const DEFAULT_STAFF_LIST: StaffMember[] = [
  { id: 'chairman', title: 'رئيس مجلس الإدارة', desc: 'الاعتماد النهائي للقرارات المالية والإدارية، والإشراف الاستراتيجي الشامل وكافة الصلاحيات.', name: '', reward: '' },
  { id: 'admin_director', title: 'المدير الإداري', desc: 'المتابعة اليومية وإدارة الباحثين والمدخلين، مراجعة الحالات وقبولها أو رفضها إدارياً.', name: '', reward: '' },
  { id: 'finance_director', title: 'المدير المالي', desc: 'اعتماد وصرف ميزانيات البرامج والمشاريع والمراجعة الحسابية والرقابة على الصرف.', name: '', reward: '' },
  { id: 'data_entry_1', title: 'مدخل بيانات (1)', desc: 'استلام الاستمارات الورقية وتدقيقها جغرافياً وعائلياً، وأرشفة الحالات إلكترونياً على المنصة.', name: '', reward: '' },
  { id: 'data_entry_2', title: 'مدخل بيانات (2)', desc: 'استلام الاستمارات الورقية وتدقيقها جغرافياً وعائلياً، وأرشفة الحالات إلكترونياً على المنصة.', name: '', reward: '' },
  { id: 'field_researcher_1', title: 'باحث ميداني اجتماعي (1)', desc: 'المقابلة الأولى للأسر، النزول الميداني للمعاينة العينية وجمع الأوراق الثبوتية وتعبئة استمارات الحالة.', name: '', reward: '' },
  { id: 'field_researcher_2', title: 'باحث ميداني اجتماعي (2)', desc: 'المقابلة الأولى للأسر، النزول الميداني للمعاينة العينية وجمع الأوراق الثبوتية وتعبئة استمارات الحالة.', name: '', reward: '' },
  { id: 'field_researcher_3', title: 'باحث ميداني اجتماعي (3)', desc: 'المقابلة الأولى للأسر، النزول الميداني للمعاينة العينية وجمع الأوراق الثبوتية وتعبئة استمارات الحالة.', name: '', reward: '' },
  { id: 'field_researcher_4', title: 'باحث ميداني اجتماعي (4)', desc: 'المقابلة الأولى للأسر، النزول الميداني للمعاينة العينية وجمع الأوراق الثبوتية وتعبئة استمارات الحالة.', name: '', reward: '' },
];

export function useStaffRewards() {
  const [staffList, setStaffList] = useState<StaffMember[]>(() => {
    try {
      const saved = localStorage.getItem('wama_staff_list_rewards');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error("Failed to load staff list from localStorage", e);
    }
    return DEFAULT_STAFF_LIST;
  });

  useEffect(() => {
    try {
      localStorage.setItem('wama_staff_list_rewards', JSON.stringify(staffList));
    } catch (e) {
      console.error("Failed to save staff list to localStorage", e);
    }
  }, [staffList]);

  return { staffList, setStaffList };
}
