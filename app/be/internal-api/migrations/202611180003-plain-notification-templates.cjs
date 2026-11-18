"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE notification_template
      SET subject_email = btrim(
            regexp_replace(
              regexp_replace(
                regexp_replace(subject_email, '<[^>]*>', '', 'gi'),
                '\\[ExecuTrain[[:space:]]+MIS\\][[:space:]]*', '', 'gi'
              ),
              'ExecuTrain([[:space:]]+MIS)?', '', 'gi'
            )
          ),
          content = btrim(
            regexp_replace(
              regexp_replace(
                regexp_replace(
                  regexp_replace(
                    regexp_replace(
                      regexp_replace(content, '<br[[:space:]]*/?>', E'\\n', 'gi'),
                      '</(p|div|li|tr|h[1-6])[[:space:]]*>', E'\\n', 'gi'
                    ),
                    '<[^>]*>', '', 'gi'
                  ),
                  'Sistem[[:space:]]+MIS[[:space:]]+ExecuTrain', '', 'gi'
                ),
                '\\[ExecuTrain[[:space:]]+MIS\\][[:space:]]*', '', 'gi'
              ),
              'ExecuTrain([[:space:]]+MIS)?', '', 'gi'
            )
          ),
          updated_at = CURRENT_TIMESTAMP
      WHERE channel IN ('EMAIL', 'IN_APP')
        AND (subject_email ~* 'ExecuTrain|<[^>]*>' OR content ~* 'ExecuTrain|<[^>]*>');
    `);
  },

  async down() {
    // This normalization intentionally removes presentation markup and brand text,
    // so restoring those values would require overwriting later admin edits.
  },
};
