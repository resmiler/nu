# Страницы в книге пронумерованы последовательно, начиная с 1.
# Всего сумма кол-ва символов в числах страниц - 1578.
# Сколько страниц в книге?
# 
# Пример:
#
# В книге 12 страниц, из них 9 страниц с одним знаком (1,2...,9) и три с двумя знаками (10, 11, 12).
# Расчет количества знаков: 1х9 + 3х2 = 15.


page_symbols_total = 1577 # <<<=== enter count of total pages symbols 

page_symbols_current = page_symbols_total
page_count = 0
current_dights = 0
complete_flag = False

while not complete_flag:
  current_dights += 1
  page_length_current['len'] = current_dights
  page_length_current['count'] = 9 * 10**(current_dights-1)
  page_length_current_total = page_length_current['len'] * page_length_current['count']
  if (page_symbols_current > page_length_current_total):
    page_symbols_current -= page_length_current_total
    page_count += page_length_current['count']
  else:
    page_count_reminder = page_symbols_current % page_length_current['len']
    if (page_count_reminder > 0):
      print("ERROR: Inconsistent data input, symbols count can't be divided without reminder")
      page_count_reminder_str = f" with reminder {page_count_reminder}"
    else:
      page_count_reminder_str = ''
    page_count += page_symbols_current // page_length_current['len']
    page_symbols_current -= page_length_current['count']
    complete_flag = True
                                      
print(f"Pages count: {page_count}{page_count_reminder_str}")