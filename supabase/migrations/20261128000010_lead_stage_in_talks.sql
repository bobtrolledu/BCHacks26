-- "In talks": the last stage before a sale, added to the lead board.
alter type public.lead_status add value if not exists 'in_talks' after 'follow_up_required';
