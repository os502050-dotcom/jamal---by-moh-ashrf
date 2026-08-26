import * as React from 'react';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths
} from 'date-fns';
import { ar } from 'date-fns/locale';
import { cn, toArabicDigits } from '../../../../lib/utils';
import type { MeetingCalendarProps } from './board.types';

export function MeetingCalendar({ meetings }: MeetingCalendarProps) {

  const [currentDate, setCurrentDate] = useState(new Date());

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const calendarDays = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-6">
        <h4 className="font-bold text-slate-900 text-lg">
          {toArabicDigits(format(currentDate, 'MMMM yyyy', { locale: ar }))}
        </h4>
        <div className="flex gap-2">
          <button onClick={prevMonth} className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
            <ChevronRight className="w-5 h-5 text-slate-600" />
          </button>
          <button onClick={nextMonth} className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
            <ChevronLeft className="w-5 h-5 text-slate-600" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 mb-2">
        {['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'].map((day) => (
          <div key={day} className="text-center text-xs font-bold text-slate-400 py-2">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 flex-1 border-t border-r border-slate-100">
        {calendarDays.map((day, i) => {
          const dayMeetings = meetings.filter(m => isSameDay(parseISO(m.date), day));
          const isCurrentMonth = isSameMonth(day, monthStart);
          const isToday = isSameDay(day, new Date());

          return (
            <div 
              key={i} 
              className={cn(
                "min-h-[80px] p-2 border-l border-b border-slate-100 transition-colors relative",
                !isCurrentMonth && "bg-slate-50/50",
                isToday && "bg-emerald-50/30"
              )}
            >
              <span className={cn(
                "text-xs font-medium",
                !isCurrentMonth ? "text-slate-300" : "text-slate-600",
                isToday && "text-emerald-600 font-bold"
              )}>
                {toArabicDigits(format(day, 'd'))}
              </span>
              <div className="mt-1 space-y-1">
                {dayMeetings.map(m => (
                  <div 
                    key={m.id} 
                    className="text-[10px] p-1 bg-emerald-100 text-emerald-700 rounded border border-emerald-200 truncate cursor-help"
                    title={`${m.title} - ${m.time}`}
                  >
                    {m.title}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
