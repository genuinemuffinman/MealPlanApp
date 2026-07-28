package com.genuinemuffinman.mealapp.data.local

import com.google.common.truth.Truth.assertThat
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Test

class MealPlanWeekDaoTest {
    private lateinit var db: MealAppDatabase
    private lateinit var dao: MealPlanWeekDao

    @Before
    fun setup() {
        db = Room.inMemoryDatabaseBuilder(
            androidx.test.core.app.ApplicationProvider.getApplicationContext(),
            MealAppDatabase::class.java
        ).build()
        dao = db.mealPlanWeekDao()
    }

    @Test
    fun insertSameWeekTwiceReplaces() = runBlocking {
        val week = MealPlanWeek(startDate = 1L)
        dao.insert(week)
        dao.insert(week)
        val all = dao.observeAll().first()
        assertThat(all).hasSize(1)
    }

    @Test
    fun getByStartDateResolves() = runBlocking {
        dao.insert(MealPlanWeek(startDate = 42L))
        val found = dao.getByStartDate(42L, "default")
        assertThat(found).isNotNull()
        assertThat(found!!.startDate).isEqualTo(42L)
    }
}
